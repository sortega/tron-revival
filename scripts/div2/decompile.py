#!/usr/bin/env python3
"""Decompiler for programs compiled with DIV Games Studio 2 (MS-DOS).

A DIV2 executable is a 602-byte loader followed by the program's memory image: 9 header
words, the length of the rest, and the rest compressed with zlib. The image holds the
globals (predefined ones first, then literal strings, then the program's own), the bytecode
of a stack machine and the initial values of the locals of a process. This script turns the
bytecode back into DIV source: expressions from the stack operations, IF / WHILE / FOR /
FROM / REPEAT / LOOP / SWITCH from the fixed shapes the compiler gives them.

Names are not in the executable. builtins.json has those of the language (from the
compiler's ltobj.def); a names file gives the program's own (globals, locals, processes,
privates), by address. Anything without a name comes out as gNNNN, locNN, pN or proc_NNNN.

    python3 scripts/div2/decompile.py GAME.EXE scripts/div2/builtins.json [names.json] > out.prg
    python3 scripts/div2/decompile.py --asm GAME.EXE     the raw instructions instead

For Teratron: `npm run decompile` (design/old-tron-2003.md).
"""
import json
import re
import struct
import sys
import zlib

STUB = 602
N = ("nop car asi ori xor and igu dis may men mei mai add sub mul div mod neg ptr not aid cid rng jmp jpf fun "
     "cal ret asp frm cbp cpa typ pri cse csr shr shl ipt pti dpt ptd ada sua mua dia moa ana ora xoa sra sla "
     "par rtf clo frf imp ext chk dbg car2 car3 car4 asiasp caraid carptr aidptr caraidptr caraidcpa addptr "
     "funasp caradd caraddptr carmul carmuladd carasiasp carsub cardiv").split()
_V = "ptr asi ipt pti dpt ptd ada sua mua dia moa ana ora xoa sra sla cpa".split()
N += [a + 'chr' for a in _V]
N += "strcpy strfix strcat stradd strdec strsub strlen strigu strdis strmay strmen strmei strmai cpastr".split()
N += [a + 'wor' for a in _V]
N += ['nul']
ONE = set("car rng jmp jpf fun cal cbp typ pri cse csr par clo imp ext caraid carptr caraidptr caraidcpa funasp "
          "caradd caraddptr carmul carmuladd carasiasp carsub cardiv".split())
BIN = {'ori': 'OR', 'xor': 'XOR', 'and': 'AND', 'igu': '==', 'dis': '!=', 'may': '>', 'men': '<', 'mei': '<=',
       'mai': '>=', 'add': '+', 'sub': '-', 'mul': '*', 'div': '/', 'mod': '%', 'shr': '>>', 'shl': '<<'}
ASG = {'ada': '+=', 'sua': '-=', 'mua': '*=', 'dia': '/=', 'moa': '%=', 'ana': '&=', 'ora': '|=', 'xoa': '^=',
       'sra': '>>=', 'sla': '<<='}
PREC = {'OR': 1, 'XOR': 1, 'AND': 2, '==': 3, '!=': 3, '>': 3, '<': 3, '<=': 3, '>=': 3, '+': 5, '-': 5,
        '*': 6, '/': 6, '%': 6, '>>': 4, '<<': 4}


def load(exe):
    d = open(exe, 'rb').read()
    head = d[STUB:STUB + 36]
    body = zlib.decompress(d[STUB + 40:])
    raw = head + body
    return list(struct.unpack('<%di' % (len(raw) // 4), raw))


def disassemble(m, start, end):
    i, out = start, []
    while i < end:
        op = m[i]
        n = N[op] if 0 <= op < len(N) else '??%d' % op
        if n == 'pri':
            t = m[i + 1]
            out.append((i, n, [t] + m[i + 2:t]))
            i = t
            continue
        k = 1 if n in ONE else {'car2': 2, 'car3': 3, 'car4': 4}.get(n, 0)
        out.append((i, n, m[i + 1:i + 1 + k]))
        i += 1 + k
    return out


def load_builtins(path):
    """Predefined globals and locals (name by offset) and functions (code -> name, number of parameters)."""
    t = json.load(open(path))
    return ({int(k): v for k, v in t['globals'].items()}, t['globals_end'],
            {int(k): v for k, v in t['locals'].items()}, t['locals_end'],
            {int(k): tuple(v) for k, v in t['functions'].items()})


class Dec:
    def __init__(self, m, ltobj, names):
        self.m = m
        self.pg, self.g0, self.pl, self.l0, self.funcs = load_builtins(ltobj)
        self.code0, self.code1 = m[1], m[2]
        self.npub = m[6]
        self.names = names
        self.gn = {int(k): v for k, v in names.get('globals', {}).items()}
        self.ln = {int(k): v for k, v in names.get('locals', {}).items()}
        self.gstruct = {int(k): v for k, v in names.get('structs', {}).items()}
        self.pn = {int(k): v for k, v in names.get('procs', {}).items()}
        self.priv = {int(k): {int(a): b for a, b in v.items()} for k, v in names.get('privates', {}).items()}
        self.consts = names.get('consts', {})
        self.ins = disassemble(m, self.code0, self.code1)
        # literal strings live between the predefined globals and the user globals
        self.str_end = names.get('strings_end', self.g0)
        self.procs = {}   # addr -> dict
        cur = None
        for a, n, o in self.ins:
            if n == 'typ':
                cur = {'addr': a, 'type': o[0], 'ins': [], 'nparams': 0, 'func': False}
                self.procs[a] = cur
            cur['ins'].append((a, n, o))
            if n == 'cbp' and len(cur['ins']) <= 3:
                cur['nparams'] = o[0]
            if n == 'nop' and len(cur['ins']) == 2:
                cur['func'] = True
        self.types = {p['type']: a for a, p in self.procs.items()}

    # ---- names
    def pname(self, addr):
        return self.pn.get(addr, 'proc_%d' % addr)

    def string_at(self, a):
        b = b''
        while True:
            w = struct.pack('<i', self.m[a])
            a += 1
            if b'\0' in w:
                b += w[:w.index(b'\0')]
                break
            b += w
        return b.decode('cp850')

    def gname(self, off, idx=None):
        """Name of the global at off, optionally indexed by an expression string."""
        if idx is None:
            if off in self.gn:
                return self.gn[off]
            if off in self.pg:
                return self.pg[off]
            # inside a named array / struct?
            base = max([k for k in self.gn if k <= off], default=None)
            if base is not None and base in self.gstruct:
                st = self.gstruct[base]
                rel = off - base
                if rel < st['count'] * len(st['fields']):
                    fl = st['fields']
                    if len(fl) == 1:
                        return '%s[%d]' % (self.gn[base], rel)
                    return '%s[%d].%s' % (self.gn[base], rel // len(fl), fl[rel % len(fl)])
            pb = max([k for k in self.pg if k <= off], default=None)
            if pb is not None and off < self.g0 and off - pb < 1100:
                return '%s[%d]' % (self.pg[pb], off - pb)
            return 'g%d' % off
        nm = self.gn.get(off) or self.pg.get(off) or 'g%d' % off
        return '%s[%s]' % (nm, idx)

    def lname(self, off, proc):
        if off >= self.npub:
            pv = self.priv.get(proc, {})
            return self.arr(pv, off) or 'p%d' % (off - self.npub)
        r = self.arr(self.ln, off)
        if r:
            return r
        if off in self.pl:
            return self.pl[off]
        return 'loc%d' % off

    @staticmethod
    def arr(tbl, off):
        """Look off up in a table of names where "name[n]" declares an array of n words."""
        base = max([k for k in tbl if k <= off], default=None)
        if base is None:
            return None
        mm = re.match(r'(\w+)\[(\d+)\]$', tbl[base])
        if mm:
            return '%s[%d]' % (mm.group(1), off - base) if off - base < int(mm.group(2)) else None
        return tbl[base] if base == off else None

    # ---- expression rendering
    def addr(self, e, proc):
        """Render the variable an address expression points to."""
        field = 0
        nfield = 0
        while e[0] == 'bin' and e[1] == '+' and e[3][0] == 'k' and e[2][0] != 'k':
            field += e[3][1]
            nfield += 1
            e = e[2]
        if e[0] == 'k':
            return self.gname(e[1] + field)
        if e[0] == 'la':
            return self.lname(e[1] + field, proc)
        if e[0] == 'bin' and e[1] == '+':
            base, idx = e[2], e[3]
            if base[0] == 'k':
                return self.garray(base[1], idx, field, proc)
            if base[0] == 'la':
                nm = self.lname(base[1], proc)
                nm = re.sub(r'\[0?\]$', '', nm)
                if field:
                    return '%s[%s].%s' % (nm, self.x(idx, proc), self.lname(field, None))
                s = '%s[%s]' % (nm, self.x(idx, proc))
                return s + ('.+%d' % field if field else '')
            if base[0] == 'bin' and base[1] == '+' and base[3][0] == 'k' and not nfield:
                # remote array: (id).local[idx]
                nm = re.sub(r'\[0?\]$', '', self.lname(base[3][1], None))
                return '%s.%s[%s]' % (self.x(base[2], proc, 9), nm, self.x(idx, proc))
        if nfield:
            return '%s.%s' % (self.x(e, proc, 9), self.lname(field, None))
        return '[%s]' % self.x(e, proc)

    def garray(self, base, idx, field, proc):
        nm = self.gn.get(base) or self.pg.get(base) or 'g%d' % base
        st = self.gstruct.get(base)
        if st and len(st['fields']) > 1:
            n = len(st['fields'])
            # idx is expected as X*n (+ more)
            if idx[0] == 'bin' and idx[1] == '*' and idx[3] == ('k', n):
                return '%s[%s].%s' % (nm, self.x(idx[2], proc), st['fields'][field % n] if field < n else '+%d' % field)
            dims = st.get('dims')
            if dims:
                # flatten the sum of products into [a][b]... by multiplier
                terms = []

                def flat(t):
                    if t[0] == 'bin' and t[1] == '+':
                        flat(t[2])
                        flat(t[3])
                    else:
                        terms.append(t)
                flat(idx)
                out = []
                for mult in dims:
                    hit = [t for t in terms if t[0] == 'bin' and t[1] == '*' and t[3] == ('k', mult)]
                    if hit:
                        terms.remove(hit[0])
                        out.append(self.x(hit[0][2], proc))
                    else:
                        out.append('0')
                if not terms:
                    return '%s%s.%s' % (nm, ''.join('[%s]' % o for o in out), st['fields'][field % n])
        s = '%s[%s]' % (nm, self.x(idx, proc))
        return s + ('.+%d' % field if field else '')

    def const(self, v, hint=None):
        if hint == 'type' and v in self.types:
            return 'type ' + self.pname(self.types[v])
        if self.g0 <= v < self.str_end:
            return json.dumps(self.string_at(v), ensure_ascii=False)
        return str(v)

    def x(self, e, proc, prec=0):
        k = e[0]
        if k == 'k':
            if e[1] in self.types:
                return 'type ' + self.pname(self.types[e[1]])
            s = self.const(e[1])
            return '(%s)' % s if e[1] < 0 and prec > 5 else s
        if k == 'la':
            return '&' + self.lname(e[1], proc)
        if k == 'id':
            return 'id'
        if k == 'd':
            return self.addr(e[1], proc)
        if k == 'un':
            return '%s%s' % (e[1], self.x(e[2], proc, 8))
        if k == 'bin':
            op = e[1]
            if op == '+' and (e[2][0] in ('la',) or (e[2][0] == 'k' and e[2][1] >= self.str_end and e[3][0] != 'k'
                                                      and e[2][1] < self.code0)):
                return '&' + self.addr(e, proc)
            p = PREC[op]
            s = '%s %s %s' % (self.x(e[2], proc, p), op, self.x(e[3], proc, p + 1))
            return '(%s)' % s if p < prec or (p <= 2 and prec in (1, 2, 3) and prec != p) else s
        if k == 'call':
            return '%s(%s)' % (e[1], ', '.join(self.arg(e[1], i, a, proc) for i, a in enumerate(e[2])))
        if k == 'asg':
            s = '%s %s %s' % (self.addr(e[2], proc), e[1], self.x(e[3], proc))
            return '(%s)' % s if prec else s
        if k == 'inc':
            v = self.addr(e[2], proc)
            return {'ipt': '++' + v, 'pti': v + '++', 'dpt': '--' + v, 'ptd': v + '--'}[e[1]]
        if k == 'sw':
            return '<switch>'
        return '<%r>' % (e,)

    def arg(self, fn, i, a, proc):
        if a[0] == 'k':
            key = '%s:%d' % (fn, i)
            tbl = self.consts.get(key)
            if tbl and str(a[1]) in tbl:
                return tbl[str(a[1])]
            if a[1] in self.gn and a[1] >= self.str_end and fn in self.names.get('addr_args', []):
                return '&' + self.gname(a[1])
        return self.x(a, proc)

    # ---- per process: linear items
    def items(self, p):
        proc = p['addr']
        st = []      # expression stack
        out = []
        start = [None]
        params = []
        privs = []

        def emit(a, kind, **kw):
            d = {'addr': start[0] if start[0] is not None else a, 'at': a, 'kind': kind}
            d.update(kw)
            out.append(d)
            start[0] = None

        def real_depth():
            return len([s for s in st if s[0] != 'sw'])

        body_started = False
        for (a, n, o) in p['ins']:
            if not body_started:
                if n in ('typ', 'cbp') or (n == 'nop' and len(out) == 0 and not st):
                    continue
                if n == 'caraidcpa':
                    params.append(o[0])
                    continue
                if n == 'par':
                    continue
                if n == 'pri':
                    privs.append((a, o[1:]))
                    continue
                body_started = True
            if real_depth() == 0 and start[0] is None:
                start[0] = a
            if n in ('car', 'car2', 'car3', 'car4'):
                for v in o:
                    st.append(('k', v))
            elif n == 'caraid':
                st.append(('la', o[0]))
            elif n == 'carptr':
                st.append(('d', ('k', o[0])))
            elif n == 'caraidptr':
                st.append(('d', ('la', o[0])))
            elif n == 'aid':
                t = st.pop()
                st.append(('la', t[1]) if t[0] == 'k' else ('bin', '+', ('la', 0), t))
            elif n == 'aidptr':
                t = st.pop()
                st.append(('d', ('la', t[1]) if t[0] == 'k' else ('bin', '+', ('la', 0), t)))
            elif n == 'cid':
                st.append(('id',))
            elif n == 'ptr':
                st.append(('d', st.pop()))
            elif n == 'addptr':
                b = st.pop()
                a2 = st.pop()
                st.append(('d', ('bin', '+', a2, b)))
            elif n == 'caradd':
                t = st.pop()
                st.append(('la', t[1] + o[0]) if t[0] == 'la' else ('bin', '+', t, ('k', o[0])))
            elif n == 'caraddptr':
                st.append(('d', ('bin', '+', st.pop(), ('k', o[0]))))
            elif n == 'carmul':
                st.append(('bin', '*', st.pop(), ('k', o[0])))
            elif n == 'carmuladd':
                b = st.pop()
                a2 = st.pop()
                st.append(('bin', '+', a2, ('bin', '*', b, ('k', o[0]))))
            elif n == 'carsub':
                st.append(('bin', '-', st.pop(), ('k', o[0])))
            elif n == 'cardiv':
                st.append(('bin', '/', st.pop(), ('k', o[0])))
            elif n in BIN:
                b = st.pop()
                a2 = st.pop()
                st.append(('bin', BIN[n], a2, b))
            elif n == 'neg':
                st.append(('un', '-', st.pop()))
            elif n == 'not':
                st.append(('un', '!', st.pop()))
            elif n in ('rng', 'chk', 'nul', 'dbg', 'nop'):
                pass
            elif n in ('fun', 'funasp'):
                name, ar = self.funcs.get(o[0], ('fun%d' % o[0], 0))
                args = [st.pop() for _ in range(ar)][::-1]
                st.append(('call', name, args))
                if n == 'funasp':
                    emit(a, 'stmt', e=st.pop())
            elif n == 'cal':
                ar = self.procs[o[0]]['nparams']
                args = [st.pop() for _ in range(ar)][::-1]
                st.append(('call', self.pname(o[0]), args))
            elif n == 'asi':
                v = st.pop()
                ad = st.pop()
                st.append(('asg', '=', ad, v))
            elif n == 'asiasp':
                v = st.pop()
                ad = st.pop()
                emit(a, 'stmt', e=('asg', '=', ad, v))
            elif n == 'carasiasp':
                ad = st.pop()
                emit(a, 'stmt', e=('asg', '=', ad, ('k', o[0])))
            elif n in ASG:
                v = st.pop()
                ad = st.pop()
                st.append(('asg', ASG[n], ad, v))
            elif n in ('ipt', 'pti', 'dpt', 'ptd'):
                st.append(('inc', n, st.pop()))
            elif n == 'asp':
                if st and st[-1][0] == 'sw':
                    if a == st[-1][1] - 1:
                        st.pop()
                        emit(a, 'swend')
                    else:
                        emit(a, 'swasp')
                else:
                    emit(a, 'stmt', e=st.pop())
            elif n == 'frm':
                emit(a, 'stmt', text='FRAME')
            elif n == 'frf':
                emit(a, 'stmt', text=None, frame=st.pop())
            elif n == 'ret':
                emit(a, 'stmt', text='RETURN')
            elif n == 'rtf':
                emit(a, 'stmt', text=None, ret=st.pop())
            elif n == 'jpf':
                emit(a, 'jpf', cond=st.pop(), target=o[0])
            elif n == 'jmp':
                emit(a, 'jmp', target=o[0])
            elif n == 'clo':
                emit(a, 'clo', target=o[0])
            elif n in ('cse', 'csr'):
                hi = st.pop() if n == 'csr' else None
                lo = st.pop()
                if st[-1][0] != 'sw':
                    e = st.pop()
                    st.append(('sw', None))
                    s0 = start[0]
                    start[0] = s0
                    out.append({'addr': s0, 'at': a, 'kind': 'switch', 'e': e, 'sw': len(st) - 1})
                    start[0] = None
                    out[-1]['case_addr'] = None
                nxt = o[0]
                if self.m[nxt - 2] == 23 and st[-1][1] is None:   # jmp END before the next case
                    # only trust it when this cse closes its group (next instr is not a jmp to the body)
                    idx = [i for i, t in enumerate(p['ins']) if t[0] == a][0]
                    if p['ins'][idx + 1][1] != 'jmp':
                        st[-1] = ('sw', self.m[nxt - 1])
                        for it in reversed(out):
                            if it['kind'] == 'switch' and it.get('end') is None:
                                it['end'] = self.m[nxt - 1]
                                break
                emit(a, 'case', lo=lo, hi=hi, target=nxt)
            elif n == 'cpa':
                ad = st.pop()
                params.append(ad)
                start[0] = None
            else:
                emit(a, 'stmt', text='/* %s %s */' % (n, o))
        p['params'] = params
        p['privs'] = privs
        if real_depth():
            out.append({'addr': -1, 'at': -1, 'kind': 'stmt', 'text': '/* stack not empty: %r */' % st})
        return out

    # ---- structuring
    def structure(self, p):
        its = self.items(p)
        proc = p['addr']
        end_addr = max(i[0] for i in p['ins']) + 5
        byaddr = {}
        for i, it in enumerate(its):
            byaddr.setdefault(it['addr'], i)
        n = len(its)

        def idx_of(addr):
            """Index of the item starting at addr (or n when addr is past the end)."""
            if addr in byaddr:
                return byaddr[addr]
            later = [i for i, it in enumerate(its) if it['addr'] >= addr]
            return later[0] if later else n

        X = lambda e, pr=0: self.x(e, proc, pr)

        done = set()

        def simple(it):
            done.add(id(it))
            if it.get('text'):
                return it['text'] + ';'
            if 'frame' in it:
                return 'FRAME(%s);' % X(it['frame'])
            if 'ret' in it:
                return 'RETURN(%s);' % X(it['ret'])
            return X(it['e']) + ';'

        claimed = set()

        def from_loop(i, t, L, pad):
            """FROM v=a TO b [STEP s]: `v = a; WHILE (v <= b) ...; v += s; END` (the compiler writes it so)."""
            c = its[i]['cond']
            last = its[t - 2]
            if not (c[0] == 'bin' and c[1] in ('<=', '>=') and c[3][0] == 'k' and c[2][0] == 'd'):
                return None
            if not (last['kind'] == 'stmt' and last.get('e') and last['e'][0] == 'asg' and last['e'][1] == '+='
                    and last['e'][2] == c[2][1] and last['e'][3][0] == 'k' and t - 2 > i):
                return None
            if not (i > 0 and its[i - 1]['kind'] == 'stmt' and its[i - 1].get('e') and its[i - 1]['e'][0] == 'asg'
                    and its[i - 1]['e'][1] == '=' and its[i - 1]['e'][2] == c[2][1] and its[i - 1]['e'][3][0] == 'k'
                    and L and L[-1].startswith(pad) and not L[-1].startswith(pad + ' ')):
                return None
            step = last['e'][3][1]
            done.add(id(last))
            return 'FROM %s = %d TO %d%s;' % (X(c[2]), its[i - 1]['e'][3][1], c[3][1],
                                              '' if abs(step) == 1 else ' STEP %d' % step)

        def block(lo, hi, brk, cont, ind):
            """Render items lo..hi-1. brk / cont are the addresses a break / continue would jump to."""
            L = []
            pad = '  ' * ind
            i = lo
            while i < hi:
                it = its[i]
                k = it['kind']
                if k == 'jpf' and it['target'] > it['at']:
                    t = idx_of(it['target'])
                    tgt = it['target']
                    # FOR: jpf END; jmp BODY; incr...; jmp COND; BODY: ...; jmp INCR; END:
                    if i + 1 < hi and its[i + 1]['kind'] == 'jmp' and its[i + 1]['target'] > its[i + 1]['at']:
                        b = idx_of(its[i + 1]['target'])
                        if b <= t and its[b - 1]['kind'] == 'jmp' and its[b - 1]['target'] == it['addr'] \
                                and its[t - 1]['kind'] == 'jmp' and i + 2 < n and its[t - 1]['target'] == its[i + 2]['addr']:
                            incr = [simple(q)[:-1] for q in its[i + 2:b - 1]]
                            init = ''
                            if L and L[-1].startswith(pad) and not L[-1].startswith(pad + ' ') \
                                    and re.match(r'^[\w\.\[\]]+ = [^;]*;$', L[-1].strip()) and its[i - 1]['kind'] == 'stmt':
                                init = L.pop().strip()[:-1]
                            L.append(pad + 'FOR (%s; %s; %s)' % (init, X(it['cond']), ', '.join(incr)))
                            L += block(b, t - 1, tgt, its[i + 2]['addr'], ind + 1)
                            L.append(pad + 'END')
                            i = t
                            continue
                # REPEAT: a later backward jpf to here
                rep = [j for j in range(i, hi) if its[j]['kind'] == 'jpf' and its[j]['target'] == it['addr']
                       and its[j]['at'] > it['addr']]
                wh = None
                if k == 'jpf' and it['target'] > it['at']:
                    t = idx_of(it['target'])
                    if t - 1 > i and t <= hi and its[t - 1]['kind'] == 'jmp' and its[t - 1]['target'] == it['addr']:
                        wh = t
                if rep and not wh:
                    j = rep[-1]
                    nxt = its[j + 1]['addr'] if j + 1 < n else end_addr
                    L.append(pad + 'REPEAT')
                    # the condition item is j itself; its body is i..j-1 plus statements folded in j's address
                    L += block(i, j, nxt, it['addr'], ind + 1) if j > i else []
                    L.append(pad + 'UNTIL (%s);' % X(its[j]['cond']))
                    i = j + 1
                    continue
                # LOOP: a later backward jmp to here that is not a while
                if i not in claimed:
                    lp = [j for j in range(wh or i + 1, hi) if its[j]['kind'] == 'jmp' and its[j]['target'] == it['addr']]
                    if lp:
                        claimed.add(i)
                        j = lp[-1]
                        nxt = its[j + 1]['addr'] if j + 1 < n else end_addr
                        # make sure this is not the increment part of a FOR (handled below)
                        L.append(pad + 'LOOP')
                        L += block(i, j, nxt, it['addr'], ind + 1)
                        L.append(pad + 'END')
                        i = j + 1
                        continue
                if k == 'jpf':
                    t = idx_of(it['target'])
                    tgt = it['target']
                    if wh:
                        fr = from_loop(i, t, L, pad)
                        if fr:
                            L.pop()
                            L.append(pad + fr)
                            L += block(i + 1, t - 2, tgt, its[t - 2]['addr'], ind + 1)
                            L.append(pad + 'END')
                            i = t
                            continue
                        L.append(pad + 'WHILE (%s)' % X(it['cond']))
                        L += block(i + 1, t - 1, tgt, it['addr'], ind + 1)
                        L.append(pad + 'END')
                        i = t
                        continue
                    if tgt > it['at'] and t <= hi:
                        # IF, maybe with ELSE
                        last = its[t - 1] if t - 1 > i else None
                        if last and last['kind'] == 'jmp' and last['target'] > last['at'] and last['target'] != brk \
                                and last['target'] != cont and idx_of(last['target']) <= hi \
                                and last['target'] >= tgt:
                            e = idx_of(last['target'])
                            L.append(pad + 'IF (%s)' % X(it['cond']))
                            L += block(i + 1, t - 1, brk, cont, ind + 1)
                            if e > t:
                                L.append(pad + 'ELSE')
                                L += block(t, e, brk, cont, ind + 1)
                            L.append(pad + 'END')
                            i = e
                            continue
                        L.append(pad + 'IF (%s)' % X(it['cond']))
                        L += block(i + 1, t, brk, cont, ind + 1)
                        L.append(pad + 'END')
                        i = t
                        continue
                    L.append(pad + 'IF (!(%s)) GOTO L%d; END' % (X(it['cond']), tgt))
                    i += 1
                    continue
                if k == 'jmp':
                    if it['target'] == brk:
                        L.append(pad + 'BREAK;')
                    elif it['target'] == cont:
                        L.append(pad + 'CONTINUE;')
                    else:
                        L.append(pad + 'GOTO L%d; // from %d' % (it['target'], it['at']))
                    i += 1
                    continue
                if k == 'switch':
                    endaddr = it.get('end')
                    L.append(pad + 'SWITCH (%s)' % X(it['e']))
                    j = i + 1
                    e = idx_of(endaddr) if endaddr else hi
                    while j < e:
                        q = its[j]
                        if q['kind'] == 'case':
                            vals = []
                            nxt = None
                            while its[j]['kind'] in ('case', 'jmp'):
                                if its[j]['kind'] == 'case':
                                    c = its[j]
                                    vals.append(X(c['lo']) + ('..' + X(c['hi']) if c['hi'] is not None else ''))
                                    nxt = c['target']
                                j += 1
                            assert its[j]['kind'] == 'swasp', (its[j], proc)
                            j += 1
                            ne = idx_of(nxt)
                            L.append(pad + '  CASE %s:' % ', '.join(vals))
                            L += block(j, ne - 1, brk, cont, ind + 2)
                            L.append(pad + '  END')
                            j = ne
                        elif q['kind'] == 'swasp':
                            L.append(pad + '  DEFAULT:')
                            L += block(j + 1, e - 2, brk, cont, ind + 2)
                            L.append(pad + '  END')
                            j = e - 1
                        elif q['kind'] == 'swend':
                            j += 1
                        else:
                            L.append(pad + '  /* unexpected in switch: %r */' % (q,))
                            j += 1
                    L.append(pad + 'END')
                    i = e
                    continue
                if k == 'clo':
                    t = idx_of(it['target'])
                    L.append(pad + 'CLONE')
                    L += block(i + 1, t, brk, cont, ind + 1)
                    L.append(pad + 'END')
                    i = t
                    continue
                if k in ('swasp', 'swend', 'case'):
                    L.append(pad + '/* stray %s at %d */' % (k, it['at']))
                    i += 1
                    continue
                L.append(pad + simple(it))
                i += 1
            return L

        body = block(0, n, None, None, 1)
        missed = [it['at'] for it in its if it['kind'] == 'stmt' and id(it) not in done]
        if missed:
            body.append('  /* DECOMPILER: statements at %r were not rendered */' % missed)
        # the compiler closes every block with an implicit RETURN
        if body and body[-1].strip() == 'RETURN;':
            body.pop()
        return body

    def render(self):
        out = []
        out.append('// Decompiled from DIV2 bytecode by scripts/div2/decompile.py. Do not edit: regenerate.')
        out.append('// gNNNN / locNN / pN / proc_NNNN are globals, locals, privates and processes without a known name.')
        if self.names.get('invented'):
            out.append('// Names that are NOT the author\'s (code without a counterpart in the known source): '
                       + ', '.join(self.names['invented']) + '.')
        out.append('')
        out.append('// ---- literal strings and user globals (initial values) ----')
        a = self.g0
        while a < self.str_end:
            t = self.string_at(a)
            out.append('//   [%d] %s' % (a, json.dumps(t, ensure_ascii=False)))
            a += len(t.encode('cp850')) // 4 + 1
        while a < self.code0:
            nm = self.gname(a)
            v = self.m[a]
            out.append('//   [%d] %s = %s' % (a, nm, self.const(v) if self.g0 <= v < self.str_end else v))
            a += 1
        out.append('// ---- user locals (initial values) ----')
        for off in range(self.l0, self.npub):
            out.append('//   [%d] %s = %d' % (off, self.lname(off, None), self.m[self.code1 + off]))
        out.append('')
        for addr, p in self.procs.items():
            body = self.structure(p)
            pr = []
            for q in p['params']:
                pr.append(self.lname(q, addr) if isinstance(q, int) else self.addr(q, addr))
            kind = 'PROGRAM' if addr == self.code0 else ('FUNCTION' if p['func'] else 'PROCESS')
            out.append('%s %s(%s)  // @%d' % (kind, self.pname(addr), ', '.join(pr), addr))
            off = self.npub
            pv = []
            nparpriv = len([q for q in p['params'] if isinstance(q, int) and q >= self.npub])
            off += nparpriv
            for (_, vals) in p['privs']:
                for v in vals:
                    nm = self.priv.get(addr, {}).get(off) or self.lname(off, addr)
                    if not re.search(r'\[[1-9]\d*\]$', self.lname(off, addr)):
                        pv.append(nm if v == 0 else '%s=%d' % (nm, v))
                    off += 1
            if pv:
                out.append('PRIVATE ' + ', '.join(pv) + ';')
            out.append('BEGIN')
            out += body
            out.append('END')
            out.append('')
        return '\n'.join(out)


if __name__ == '__main__':
    if len(sys.argv) >= 3 and sys.argv[1] == '--asm':
        mem = load(sys.argv[2])
        for addr, name, operands in disassemble(mem, mem[1], mem[2]):
            print(addr, name, *operands)
        sys.exit(0)
    if len(sys.argv) < 3:
        sys.exit(__doc__)
    mem = load(sys.argv[1])
    nm = json.load(open(sys.argv[3])) if len(sys.argv) > 3 else {}
    print(Dec(mem, sys.argv[2], nm).render())
