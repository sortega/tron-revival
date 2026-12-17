// Decompiled from DIV2 bytecode by scripts/div2/decompile.py. Do not edit: regenerate.
// gNNNN / locNN / pN / proc_NNNN are globals, locals, privates and processes without a known name.
// Names that are NOT the author's (code without a counterpart in the known source): Salidas, Colores, PesosArma, PesosAcum, ridiculas, cogidos, panico, holocausto, ridiculo, idp (as a local), giro, EsperaAccion, MuerteRidicula, _MR, LanzaItem, Guardaespaldas, DistToro, Fiesta, Avion, Megaboom, LejosDeSalidas.

// ---- literal strings and user globals (initial values) ----
//   [1597] " Rojo "
//   [1599] " Verde "
//   [1601] " Azul "
//   [1603] " Amarillo "
//   [1606] "tron.fpg"
//   [1609] "Intro.fli"
//   [1612] "boom.fpg"
//   [1615] "tron.fpg"
//   [1618] "titlefon.fnt"
//   [1622] "panelfon.fnt"
//   [1626] "opcionfon.fnt"
//   [1630] "Inicio.wav"
//   [1633] "Escopeta.wav"
//   [1637] "armado.wav"
//   [1640] "Tiro.wav"
//   [1643] "traya.wav"
//   [1646] "Boom.wav"
//   [1649] "bombava.wav"
//   [1652] "alarma.wav"
//   [1655] "reset.wav"
//   [1658] "Turbo.wav"
//   [1661] "lento.wav"
//   [1664] "escudo.wav"
//   [1667] "fusil.wav"
//   [1670] "uah.wav"
//   [1672] "wc.wav"
//   [1674] "torno.wav"
//   [1677] "panico.wav"
//   [1680] "holoca~1.wav"
//   [1684] "TERATRON"
//   [1687] "1. Jugar(2)"
//   [1690] "2. Jugar(3)"
//   [1693] "3. Jugar(4)"
//   [1696] "4. Jugar(2 vs 2)"
//   [1701] "6. Puerta"
//   [1704] ""
//   [1705] "opciones.dat"
//   [1709] "r"
//   [1710] "opciones.dat"
//   [1714] "w"
//   [1715] "Rajados..."
//   [1718] "Rajados..."
//   [1721] "PUNTUACIONES"
//   [1725] "Ganador: "
//   [1728] "Empate"
//   [1730] "Pts"
//   [1731] "M.R."
//   [1733] "Pulse Accion. ESC para parar"
//   [1741] "PUNTUACIONES"
//   [1745] "Ganadores: "
//   [1748] " Violetas"
//   [1751] " Marrones"
//   [1754] "Empate"
//   [1756] "Pts"
//   [1757] "M.R."
//   [1759] "Violetas "
//   [1762] "Marrones"
//   [1765] "Pulse Accion. ESC para parar"
//   [1773] "tron.fpg"
//   [1776] Nombre = " Rojo "
//   [1777] Nombre[1] = " Verde "
//   [1778] Nombre[2] = " Azul "
//   [1779] Nombre[3] = " Amarillo "
//   [1780] Nombre[4] = 0
//   [1781] fotos = 0
//   [1782] boom = 0
//   [1783] titlefont = 0
//   [1784] panelfont = 0
//   [1785] opciofont = 0
//   [1786] sel = 0
//   [1787] preferencias.mapa = -1
//   [1788] Controls = 44
//   [1789] Controls[0].der = 45
//   [1790] Controls[0].esp = 29
//   [1791] Controls[1].izq = 75
//   [1792] Controls[1].der = 77
//   [1793] Controls[1].esp = 82
//   [1794] Controls[2].izq = 38
//   [1795] Controls[2].der = 39
//   [1796] Controls[2].esp = 37
//   [1797] Controls[3].izq = 83
//   [1798] Controls[3].der = 28
//   [1799] Controls[3].esp = 78
//   [1800] Controls[4].izq = 0
//   [1801] Controls[4].der = 0
//   [1802] Controls[4].esp = 0
//   [1803] Salidas = 50000
//   [1804] Salidas[0].ry = 50000
//   [1805] Salidas[0].dir = -45000
//   [1806] Salidas[1].rx = 700000
//   [1807] Salidas[1].ry = 550000
//   [1808] Salidas[1].dir = 135000
//   [1809] Salidas[2].rx = 0
//   [1810] Salidas[2].ry = 0
//   [1811] Salidas[2].dir = 0
//   [1812] Salidas[3].rx = 0
//   [1813] Salidas[3].ry = 0
//   [1814] Salidas[3].dir = 0
//   [1815] Salidas[4].rx = 50000
//   [1816] Salidas[4].ry = 50000
//   [1817] Salidas[4].dir = -45000
//   [1818] Salidas[5].rx = 700000
//   [1819] Salidas[5].ry = 50000
//   [1820] Salidas[5].dir = 225000
//   [1821] Salidas[6].rx = 50000
//   [1822] Salidas[6].ry = 550000
//   [1823] Salidas[6].dir = 45000
//   [1824] Salidas[7].rx = 0
//   [1825] Salidas[7].ry = 0
//   [1826] Salidas[7].dir = 0
//   [1827] Salidas[8].rx = 50000
//   [1828] Salidas[8].ry = 50000
//   [1829] Salidas[8].dir = -45000
//   [1830] Salidas[9].rx = 700000
//   [1831] Salidas[9].ry = 50000
//   [1832] Salidas[9].dir = 225000
//   [1833] Salidas[10].rx = 50000
//   [1834] Salidas[10].ry = 550000
//   [1835] Salidas[10].dir = 45000
//   [1836] Salidas[11].rx = 700000
//   [1837] Salidas[11].ry = 550000
//   [1838] Salidas[11].dir = 135000
//   [1839] g1839 = 0
//   [1840] g1840 = 0
//   [1841] g1841 = 0
//   [1842] Colores = 52
//   [1843] Colores[1] = 114
//   [1844] Colores[2] = 32
//   [1845] Colores[3] = 60
//   [1846] Colores[4] = 80
//   [1847] Colores[5] = 215
//   [1848] Colores[6] = 80
//   [1849] Colores[7] = 215
//   [1850] g1850 = 0
//   [1851] PesosArma = 20
//   [1852] PesosArma[1] = 15
//   [1853] PesosArma[2] = 20
//   [1854] PesosArma[3] = 20
//   [1855] PesosArma[4] = 10
//   [1856] PesosArma[5] = 15
//   [1857] PesosArma[6] = 10
//   [1858] PesosArma[7] = 10
//   [1859] PesosAcum = 20
//   [1860] PesosAcum[1] = 35
//   [1861] PesosAcum[2] = 55
//   [1862] PesosAcum[3] = 75
//   [1863] PesosAcum[4] = 85
//   [1864] PesosAcum[5] = 100
//   [1865] PesosAcum[6] = 110
//   [1866] PesosAcum[7] = 120
//   [1867] npl = 0
//   [1868] nvivos = 0
//   [1869] ids = 0
//   [1870] ids[1] = 0
//   [1871] ids[2] = 0
//   [1872] ids[3] = 0
//   [1873] ids[4] = 0
//   [1874] ptos = 0
//   [1875] ptos[1] = 0
//   [1876] ptos[2] = 0
//   [1877] ptos[3] = 0
//   [1878] ptos[4] = 0
//   [1879] ridiculas = 0
//   [1880] ridiculas[1] = 0
//   [1881] ridiculas[2] = 0
//   [1882] ridiculas[3] = 0
//   [1883] ridiculas[4] = 0
//   [1884] cogidos = 0
//   [1885] cogidos[1] = 0
//   [1886] cogidos[2] = 0
//   [1887] cogidos[3] = 0
//   [1888] cogidos[4] = 0
//   [1889] winner = 0
//   [1890] mapa = 200
//   [1891] vs = 0
//   [1892] playing = 0
//   [1893] itlch = 0
//   [1894] inicio = 0
//   [1895] escopeta = 0
//   [1896] armado = 0
//   [1897] tiro = 0
//   [1898] straya = 0
//   [1899] explosion = 0
//   [1900] bombava = 0
//   [1901] alarma = 0
//   [1902] reset = 0
//   [1903] turbo = 0
//   [1904] lento = 0
//   [1905] shield = 0
//   [1906] fusil = 0
//   [1907] uah = 0
//   [1908] wc = 0
//   [1909] torno = 0
//   [1910] panico = 0
//   [1911] holocausto = 0
//   [1912] oldx = 0
// ---- user locals (initial values) ----
//   [44] rx = 0
//   [45] ry = 0
//   [46] dir = 0
//   [47] cruces = 0
//   [48] color = 0
//   [49] escudo = 0
//   [50] vivo = 1
//   [51] num = 0
//   [52] fase = -1
//   [53] ammo = 0
//   [54] target = 0
//   [55] vel = 100
//   [56] ctrl = 1
//   [57] bocas[0] = 0
//   [58] bocas[1] = 0
//   [59] bocas[2] = 0
//   [60] ridiculo = 0
//   [61] idp = 0
//   [62] giro = 0

PROGRAM Tera_Tron()  // @1913
PRIVATE i;
BEGIN
  FRAME;
  fotos = load_fpg("tron.fpg");
  set_mode(m376x282);
  set_fps(70, 3);
  put_screen(fotos, 3);
  fade_off();
  fade_on();
  WHILE (scan_code == 0 AND fading)
    FRAME;
  END
  start_fli("Intro.fli", 28, 21);
  REPEAT
    i = frame_fli();
    FRAME(130);
  UNTIL (i == 0 OR key(_space));
  WHILE (scan_code == 0 AND !key(_space))
    FRAME;
  END
  end_fli();
  set_mode(m800x600);
  define_region(1, 0, 0, 750, 600);
  define_region(2, 750, 0, 50, 600);
  fade_off();
  boom = load_fpg("boom.fpg");
  load_pal("tron.fpg");
  titlefont = load_fnt("titlefon.fnt");
  panelfont = load_fnt("panelfon.fnt");
  opciofont = load_fnt("opcionfon.fnt");
  inicio = load_pcm("Inicio.wav", 0);
  escopeta = load_pcm("Escopeta.wav", 0);
  armado = load_pcm("armado.wav", 0);
  tiro = load_pcm("Tiro.wav", 0);
  straya = load_pcm("traya.wav", 1);
  explosion = load_pcm("Boom.wav", 0);
  bombava = load_pcm("bombava.wav", 0);
  alarma = load_pcm("alarma.wav", 1);
  reset = load_pcm("reset.wav", 0);
  turbo = load_pcm("Turbo.wav", 0);
  lento = load_pcm("lento.wav", 0);
  shield = load_pcm("escudo.wav", 0);
  fusil = load_pcm("fusil.wav", 0);
  uah = load_pcm("uah.wav", 0);
  wc = load_pcm("wc.wav", 0);
  torno = load_pcm("torno.wav", 1);
  panico = load_pcm("panico.wav", 0);
  holocausto = load_pcm("holoca~1.wav", 0);
  sel = 0;
  REPEAT
    put_screen(fotos, 1);
    write(titlefont, 400, 60, 4, "TERATRON");
    write(titlefont, 400, 160, 4, "1. Jugar(2)");
    write(titlefont, 400, 240, 4, "2. Jugar(3)");
    write(titlefont, 400, 320, 4, "3. Jugar(4)");
    write(titlefont, 400, 400, 4, "4. Jugar(2 vs 2)");
    write(titlefont, 400, 560, 4, "6. Puerta");
    fade_on();
    WHILE (sel == 0)
      FOR (i = 2; i <= 7; i++)
        IF (key(i))
          sel = i - 1;
        END
      END
      IF (key(_enter))
        sel = 1;
      END
      FRAME;
    END
    delete_text(all_text);
    clear_screen();
    IF (sel > 0 AND sel < 4)
      npl = sel + 1;
      Jugar();
    END
    IF (sel == 4)
      npl = 4;
      JugarVs();
    END
    IF (sel == 5)
      Opciones();
    END
  UNTIL (sel == 6);
  exit("", 0);
END

FUNCTION Opciones()  // @2367
PRIVATE opt;
BEGIN
  LoadPreferencias();
  put_screen(fotos, 300);
  file = fotos;
  size = 37;
  x = 250;
  y = 313;
  IF (preferencias.mapa != -1)
    graph = 200 + preferencias.mapa;
    Hueco();
  ELSE
    graph = 0;
  END
  WHILE (opt != -1)
    IF (key(_esc))
      opt = -1;
    END
    IF (key(_1))
      preferencias.mapa++;
      IF (preferencias.mapa > 8)
        preferencias.mapa = -1;
        graph = 0;
        signal(type Hueco, s_kill);
      ELSE
        graph = 200 + preferencias.mapa;
        Hueco();
      END
    END
    FRAME;
  END
  clear_screen();
  delete_text(all_text);
  SavePreferencias();
  sel = 0;
END

PROCESS Hueco()  // @2502
BEGIN
  z = 1;
  file = fotos;
  graph = 6;
  x = 250;
  y = 313;
  WHILE (sel == 5)
    FRAME;
  END
END

FUNCTION LoadPreferencias()  // @2538
PRIVATE F;
BEGIN
  F = fopen("opciones.dat", "r");
  IF (F)
    fread(&preferencias, 1, F);
    fclose(F);
  END
END

FUNCTION SavePreferencias()  // @2570
PRIVATE F;
BEGIN
  F = fopen("opciones.dat", "w");
  fwrite(&preferencias, 1, F);
  fclose(F);
END

FUNCTION Jugar()  // @2598
PRIVATE i;
BEGIN
  put_screen(fotos, mapa);
  vs = 0;
  winner = -1;
  nvivos = 0;
  playing = 1;
  FOR (i = 0; i < npl; i++)
    ids[i] = Jugador(i);
  END
  sound(inicio, 256, 256);
  WHILE (nvivos < npl)
    FRAME;
  END
  itlch = ItemLauncher();
  WHILE (nvivos > 1)
    FRAME;
    IF (key(_esc))
      exit("Rajados...", 0);
    END
  END
  playing = 0;
  IF (nvivos == 1)
    FOR (i = 0; i < npl; i++)
      IF (ids[i].vivo)
        winner = i;
        ptos[i]++;
        ids[i].vivo = 0;
      END
    END
  END
  Resultados();
  signal(type Jugador, s_kill_tree);
  signal(type ItemLauncher, s_kill_tree);
  signal(type Disparo, s_kill_tree);
  signal(type BombaH, s_kill_tree);
  signal(type Cerradura, s_kill_tree);
  signal(type Traya, s_kill);
  signal(type Item, s_kill_tree);
  signal(type Boca, s_kill);
  signal(type CMarck, s_kill);
  signal(type SMarck, s_kill);
  mapa++;
  IF (mapa > 208)
    mapa = 200;
  END
END

FUNCTION JugarVs()  // @2843
PRIVATE i;
BEGIN
  put_screen(fotos, mapa);
  vs = 1;
  winner = -1;
  nvivos = 0;
  playing = 1;
  FOR (i = 0; i < npl; i++)
    ids[i] = Jugador(i);
  END
  sound(inicio, 128, 256);
  WHILE (nvivos < npl)
    FRAME;
    IF (key(_esc))
      exit("Rajados...", 0);
    END
  END
  itlch = ItemLauncher();
  WHILE (ids[0].vivo + ids[2].vivo > 0 AND ids[1].vivo + ids[3].vivo > 0)
    FRAME;
  END
  playing = 0;
  FOR (i = 0; i < npl; i++)
    IF (ids[i].vivo)
      winner = i % 2;
      ptos[i]++;
    END
  END
  ResultadosVs();
  signal(type Jugador, s_kill_tree);
  signal(type ItemLauncher, s_kill_tree);
  signal(type Disparo, s_kill_tree);
  signal(type BombaH, s_kill_tree);
  signal(type Cerradura, s_kill_tree);
  signal(type Traya, s_kill);
  signal(type Item, s_kill_tree);
  signal(type Boca, s_kill);
  signal(type CMarck, s_kill);
  signal(type SMarck, s_kill);
  mapa++;
  IF (mapa > 208)
    mapa = 200;
  END
END

FUNCTION Resultados()  // @3112
PRIVATE i, otra;
BEGIN
  write(titlefont, 400, 100, 4, "PUNTUACIONES");
  IF (winner != -1)
    write(titlefont, 400, 200, 5, "Ganador: ");
    write(titlefont, 400, 200, 3, Nombre[winner]);
  ELSE
    write(titlefont, 400, 200, 4, "Empate");
  END
  write(panelfont, 450, 260, 5, "Pts");
  write(panelfont, 550, 260, 5, "M.R.");
  FOR (i = 0; i < npl; i++)
    write(panelfont, 350, 300 + i * 50, 5, Nombre[i]);
    write_int(panelfont, 450, 300 + i * 50, 5, &ptos[i]);
    write_int(panelfont, 550, 300 + i * 50, 5, &ridiculas[i]);
  END
  write(panelfont, 650, 500, 5, "Pulse Accion. ESC para parar");
  otra = EsperaAccion();
  delete_text(all_text);
  sel = otra * (npl - 1);
END

FUNCTION ResultadosVs()  // @3296
PRIVATE i, v, m, vr, mr, otra;
BEGIN
  v = ptos[0] + ptos[2];
  vr = ridiculas[0] + ridiculas[2];
  m = ptos[1] + ptos[3];
  mr = ridiculas[1] + ridiculas[3];
  write(titlefont, 400, 100, 4, "PUNTUACIONES");
  IF (winner != -1)
    write(titlefont, 400, 200, 5, "Ganadores: ");
    IF (winner == 0)
      write(titlefont, 400, 200, 3, " Violetas");
    ELSE
      write(titlefont, 400, 200, 3, " Marrones");
    END
  ELSE
    write(titlefont, 400, 200, 4, "Empate");
  END
  write(panelfont, 450, 260, 5, "Pts");
  write(panelfont, 550, 260, 5, "M.R.");
  write(panelfont, 350, 300, 5, "Violetas ");
  write_int(panelfont, 450, 300, 5, &v);
  write_int(panelfont, 550, 300, 5, &vr);
  write(panelfont, 350, 350, 5, "Marrones");
  write_int(panelfont, 450, 350, 5, &m);
  write_int(panelfont, 550, 350, 5, &mr);
  write(panelfont, 650, 500, 5, "Pulse Accion. ESC para parar");
  otra = EsperaAccion();
  delete_text(all_text);
  sel = otra * 4;
END

FUNCTION EsperaAccion()  // @3538
PRIVATE listo[5], nlistos, i, espera;
BEGIN
  WHILE (nlistos < npl OR espera < 100)
    IF (key(_esc))
      RETURN(0);
    END
    FOR (i = 0; i < npl; i++)
      IF (!listo[i])
        IF (key(Controls[i].esp) OR mouse.left AND i == 3)
          sound(armado, 256, 256);
          nlistos++;
          listo[i] = 1;
          IF (vs)
            put(fotos, 404 + i % 2, 450 - npl * 50 + 100 * i, 550);
          ELSE
            put(fotos, 400 + i, 450 - npl * 50 + 100 * i, 550);
          END
        END
      END
    END
    espera++;
    FRAME;
  END
  RETURN(1);
END

PROCESS Jugador(num)  // @3717
PRIVATE ax, ay, i, otro;
BEGIN
  region = 1;
  vivo = 1;
  file = fotos;
  graph = 2;
  nvivos++;
  color = Colores[num + vs * 4];
  rx = Salidas[num + (npl - 2) * 4].rx;
  ry = Salidas[num + (npl - 2) * 4].ry;
  dir = Salidas[num + (npl - 2) * 4].dir;
  x = R(rx);
  y = R(ry);
  IF (0)
    Item(x, y, 0, 2);
  END
  WHILE (vivo)
    WHILE (!playing)
      FRAME;
    END
    IF (num == 3)
      IF (mouse.x < oldx OR key(Controls[num].der))
        dir -= 4000 * ctrl;
      END
      IF (mouse.x > oldx OR key(Controls[num].izq))
        dir += 4000 * ctrl;
      END
      oldx = mouse.x;
    ELSE
      dir += (key(Controls[num].izq) - key(Controls[num].der)) * 4000 * ctrl;
    END
    rx += cos(dir);
    ry -= sin(dir);
    ax = R(rx);
    ay = R(ry);
    IF (ax >= 749)
      rx -= 750000;
    END
    IF (ax < 0)
      rx += 750000;
    END
    IF (ay >= 599)
      ry -= 600000;
    END
    IF (ay < 0)
      ry += 600000;
    END
    ax = R(rx);
    ay = R(ry);
    IF (ax != x OR ay != y)
      IF (escudo <= 0)
        IF (!Chungo(id, ax, ay))
          IF (ax != x AND ay != y AND (ax > 2 AND ay > 2 AND ay < 598 AND ax < 748))
            IF (Ondia(ax, ay, x, y))
              BREAK;
            END
          END
        ELSE
          IF (get_pixel(ax, ay) == color)
            ridiculo = 1;
          END
          BREAK;
        END
      END
      otro = collision(type Jugador);
      IF (otro)
        otro.vivo = 0;
        BREAK;
      END
      IF (collision(type Traya))
        BREAK;
      END
    END
    put_pixel(x, y, color);
    x = ax;
    y = ay;
    IF (vel > 0)
      FRAME(vel);
    ELSE
      FRAME(10);
    END
  END
  graph = 0;
  vivo = 0;
  nvivos--;
  IF (playing)
    Puf();
    sound(uah, 256, 256);
  END
  IF (ridiculo)
    MuerteRidicula(num);
  END
  LOOP
    FRAME;
  END
END

FUNCTION Puf()  // @4262
BEGIN
  x = father.x;
  y = father.y;
  _Puf(x, y);
  IF (x < 20)
    _Puf(x + 750, y);
    IF (y < 20)
      _Puf(x, y + 600);
      _Puf(x + 750, y + 600);
    ELSE
      IF (y > 580)
        _Puf(x, y - 600);
        _Puf(x + 750, y - 600);
      END
    END
  ELSE
    IF (x > 730)
      _Puf(x - 750, y);
      IF (y < 20)
        _Puf(x, y + 600);
        _Puf(x - 750, y + 600);
      ELSE
        IF (y > 580)
          _Puf(x, y - 600);
          _Puf(x - 750, y - 600);
        END
      END
    ELSE
      IF (y < 20)
        _Puf(x, y + 600);
      ELSE
        IF (y > 580)
          _Puf(x, y - 600);
        END
      END
    END
  END
END

PROCESS _Puf(x, y)  // @4473
BEGIN
  region = 1;
  file = boom;
  size = 20;
  FOR (graph = 1; graph < 40; graph++)
    FRAME(100);
  END
END

FUNCTION Chungo(fid, x, y)  // @4519
BEGIN
  IF (fid.escudo > 0)
    RETURN(0);
  END
  SWITCH (get_pixel(x, y))
    CASE fid.color:
      IF (fid.cruces > 0)
        RETURN(0);
      ELSE
        RETURN(1);
      END
    END
    CASE 0:
      RETURN(0);
    END
    DEFAULT:
      RETURN(1);
    END
  END
END

FUNCTION Ondia(x1, y1, x2, y2)  // @4597
PRIVATE i, j, sol, propios;
BEGIN
  IF (x1 > x2)
    i = x1;
    x1 = x2;
    x2 = i;
  END
  IF (y1 > y2)
    i = y1;
    y1 = y2;
    y2 = i;
  END
  sol = 0;
  FOR (i = x1; i <= x2; i++)
    FOR (j = y1; j <= y2; j++)
      sol += Chungo(father, i, j);
      IF (get_pixel(i, j) == father.color)
        propios++;
      END
    END
  END
  IF (sol >= 2)
    father.ridiculo = father.ridiculo OR propios >= 1;
    RETURN(1);
  ELSE
    RETURN(0);
  END
END

FUNCTION R(coord)  // @4773
PRIVATE res;
BEGIN
  res = coord / 1000;
  IF (coord % 1000 > 500)
    res++;
  END
  IF (coord % 1000 < -500)
    res--;
  END
  RETURN(res);
END

FUNCTION MuerteRidicula(num)  // @4824
BEGIN
  sound(panico, 256, 256);
  _MR(775, 75 + num * 150);
  ridiculas[num]++;
END

PROCESS _MR(x, y)  // @4858
BEGIN
  file = fotos;
  graph = 305;
  WHILE (playing)
    FRAME;
  END
  put(file, graph, x, y);
END

FUNCTION LanzaItem()  // @4893
PRIVATE clase, tipo, i, r;
BEGIN
  clase = rand(0, 1);
  IF (clase)
    r = rand(0, PesosAcum[7]);
    i = 0;
    WHILE (r > PesosAcum[i])
      i++;
    END
    tipo = i + 1;
  ELSE
    IF (rand(1, 100) < 25)
      tipo = 4;
    ELSE
      tipo = rand(1, 8);
    END
  END
  Item(rand(20, 730), rand(20, 580), clase, tipo);
END

PROCESS ItemLauncher()  // @5001
PRIVATE nfr, next, clase, tipo, i;
BEGIN
  Portal();
  IF (mapa == 205)
    Mano();
  END
  IF (mapa == 206)
    Guerra();
  END
  IF (mapa == 207)
    Bandas();
  END
  FOR (z = 0; z < 6 + npl; z++)
    LanzaItem();
  END
  next = rand(100, 400);
  WHILE (playing)
    FRAME;
    nfr++;
    IF (nfr >= next)
      next = nfr + rand(200, 800);
      LanzaItem();
    END
  END
END

PROCESS Item(x, y, clase, tipo)  // @5113
PRIVATE tio;
BEGIN
  vivo = 100;
  file = fotos;
  SWITCH (clase)
    CASE 0:
      IF (tipo == 8)
        graph = 109;
      ELSE
        graph = tipo + 109;
      END
    END
    CASE 1:
      graph = tipo + 116;
    END
  END
  IF (rand(1, 7) == 1)
    graph = 125;
  END
  WHILE (vivo > 0)
    FRAME;
    tio = collision(type Jugador);
    IF (tio AND playing)
      cogidos[tio.num]++;
      SWITCH (clase)
        CASE 0:
          SWITCH (tipo)
            CASE 1:
              sound(shield, 256, 256);
              CMarck(tio);
            END
            CASE 2:
              sound(shield, 256, 256);
              SMarck(tio);
            END
            CASE 3:
              put_screen(fotos, mapa);
              tio = get_id(type Cerradura);
              WHILE (tio)
                tio.vivo = 0;
                tio = get_id(type Cerradura);
              END
              sound(reset, 256, 256);
            END
            CASE 4:
              Cambiazo();
            END
            CASE 5:
              Duende(tio);
            END
            CASE 6:
              Parasito(tio, -50);
              sound(turbo, 256, 256);
            END
            CASE 7:
              Parasito(tio, 50);
              sound(lento, 256, 256);
            END
            CASE 8:
              sound(shield, 256, 256);
              Guardaespaldas(tio);
            END
          END
        END
        CASE 1:
          Weapon(tio, tipo);
          IF (tipo == 7)
            sound(turbo, 256, 256);
          END
        END
      END
      BREAK;
    END
    IF (collision(type BombaH))
      BREAK;
    END
  END
END

PROCESS Parasito(idp, delta)  // @5453
PRIVATE calvario=1400;
BEGIN
  father = itlch;
  delta = idp.vel * delta / 100;
  idp.vel += delta;
  WHILE (idp.vivo AND calvario > 0)
    calvario--;
    FRAME;
  END
  idp.vel -= delta;
END

PROCESS Guardaespaldas(idp)  // @5523
PRIVATE vgiro=4000, radio=28, alcance=38, velocidad=8, ox, oy, i, objetivo;
BEGIN
  region = 1;
  file = fotos;
  graph = 8;
  resolution = 1000;
  x = (idp.x * 1000 + radio) % 750000;
  y = idp.y * 1000 % 600000;
  WHILE (playing)
    ox = idp.x * 1000 + cos(giro) * radio;
    oy = idp.y * 1000 - sin(giro) * radio;
    objetivo = 0;
    i = get_id(type Disparo);
    WHILE (i AND !objetivo)
      IF (fget_dist(idp.x, idp.y, i.x, i.y) <= alcance AND i.idp != idp)
        objetivo = i;
      END
      i = get_id(type Disparo);
    END
    i = get_id(type Traya);
    WHILE (i AND !objetivo)
      IF (fget_dist(idp.x, idp.y, i.x, i.y) <= alcance AND i.idp != idp)
        objetivo = i;
      END
      i = get_id(type Traya);
    END
    i = get_id(type Jugador);
    WHILE (i AND !objetivo)
      IF (i != idp AND fget_dist(idp.x, idp.y, i.x, i.y) <= alcance)
        objetivo = i;
      END
      i = get_id(type Jugador);
    END
    IF (objetivo)
      ox = objetivo.x * 1000;
      oy = objetivo.y * 1000;
      giro = fget_angle(idp.x, idp.y, objetivo.x, objetivo.y);
    ELSE
      i = collision(type Guardaespaldas);
      IF (i)
        IF (i.idp == idp)
          giro = (i.giro + 180000) % 360000;
        END
      END
    END
    dir = fget_angle(x, y, ox, oy);
    IF (fget_dist(x, y, ox, oy) < radio * 1000)
      x = ox % 750000;
      y = oy % 600000;
    ELSE
      xadvance(dir, velocidad * 1000);
    END
    FRAME(0);
    i = collision(type BombaH);
    WHILE (i)
      signal(id, s_kill);
      i = collision(type BombaH);
    END
    i = collision(type Jugador);
    WHILE (i)
      IF (i != idp)
        i.vivo = 0;
      END
      i = collision(type Jugador);
    END
    giro += vgiro;
    FRAME;
  END
  put(file, graph, x / resolution, y / resolution);
END

FUNCTION DistToro(x1, y1, x2, y2)  // @6050
PRIVATE min, i, j, d;
BEGIN
  min = fget_dist(x1, y1, x2, y2);
  FROM i = -1 TO 1;
    FROM j = -1 TO 1;
      d = fget_dist(x1, y1, x2 + i * 750, y2 * 600);
      IF (d < min)
        min = d;
      END
    END
  END
  RETURN(min);
END

PROCESS Duende(idp)  // @6157
PRIVATE calvario=700;
BEGIN
  IF (idp.ctrl > 0)
    father = itlch;
    idp.ctrl = -idp.ctrl;
    WHILE (idp.vivo AND calvario > 0)
      calvario--;
      FRAME;
    END
    idp.ctrl = -idp.ctrl;
  END
END

PROCESS SMarck(idp)  // @6226
PRIVATE text, seg;
BEGIN
  IF (idp.escudo > 0)
    idp.escudo = 2100;
  ELSE
    idp.escudo = 2100;
    file = fotos;
    seg = idp.escudo / 70;
    graph = 11;
    y = idp.num * 150 + 75;
    x = 775;
    text = write_int(panelfont, x, y, 4, &seg);
    WHILE (idp.vivo AND idp.escudo > 0)
      FRAME;
      IF (playing)
        idp.escudo--;
      END
      seg = idp.escudo / 70;
    END
    delete_text(text);
  END
END

PROCESS CMarck(idp)  // @6357
PRIVATE text, seg;
BEGIN
  IF (idp.cruces > 0)
    idp.cruces = 2100;
  ELSE
    idp.cruces = 2100;
    file = fotos;
    seg = idp.cruces / 70;
    graph = 10;
    y = idp.num * 150 + 30;
    x = 775;
    text = write_int(panelfont, x, y, 4, &seg);
    WHILE (idp.vivo AND idp.cruces > 0)
      FRAME;
      IF (playing)
        idp.cruces--;
      END
      seg = idp.cruces / 70;
    END
    delete_text(text);
  END
END

FUNCTION Cambiazo()  // @6488
PRIVATE idt[5], i, j, k;
BEGIN
  IF (rand(1, 40) == 1)
    Fiesta();
    IF (rand(1, npl) == 1)
      RETURN;
    END
  END
  FOR (k = 0; k < rand(1, npl - 1); k++)
    z = 0;
    FOR (i = 0; i < npl; i++)
      IF (ids[i].vivo)
        idt[z] = ids[i];
        z++;
      END
    END
    IF (z > 1)
      x = idt[0].x;
      y = idt[0].y;
      rx = idt[0].rx;
      ry = idt[0].ry;
      dir = idt[0].dir;
      FOR (i = 0; i < z - 1; i++)
        idt[i].x = idt[i + 1].x;
        idt[i].y = idt[i + 1].y;
        idt[i].rx = idt[i + 1].rx;
        idt[i].ry = idt[i + 1].ry;
        idt[i].dir = idt[i + 1].dir;
      END
      idt[z - 1].x = x;
      idt[z - 1].y = y;
      idt[z - 1].rx = rx;
      idt[z - 1].ry = ry;
      idt[z - 1].dir = dir;
    END
  END
END

PROCESS Fiesta()  // @6897
PRIVATE calvario=700, i, r, g, b;
BEGIN
  Avion(-1);
  Avion(1);
  WHILE (playing AND calvario > 0)
    calvario--;
    r = rand(5, 63);
    g = rand(5, 63);
    b = rand(5, 63);
    FOR (i = 0; i < 6; i++)
      set_color(Colores[i], r, g, b);
    END
    FRAME;
  END
  load_pal("tron.fpg");
END

PROCESS Avion(dir)  // @7000
BEGIN
  file = fotos;
  region = 1;
  IF (dir > 0)
    graph = 40;
    x = -100;
    y = 100;
  ELSE
    graph = 41;
    x = 850;
    y = 500;
  END
  WHILE (out_region(id, 1))
    x += dir * 10;
    FRAME;
  END
  WHILE (playing AND !out_region(id, 1))
    x += dir * 6;
    FRAME;
  END
  IF (!playing)
    xput(file, graph, x, y, angle, size, flags, region);
  END
END

PROCESS Weapon(idp, tipo)  // @7112
PRIVATE text, info, factor, k, audio, i;
BEGIN
  idp.fase = -1;
  audio = 0;
  father = itlch;
  IF (idp.vivo)
    IF (idp.target)
      idp.ammo = 0;
      WHILE (idp.target)
        FRAME;
      END
    END
    idp.target = 1;
    x = 775;
    y = idp.num * 150 + 120;
    graph = tipo + 16;
    file = fotos;
    IF (tipo != 5 AND tipo != 7)
      sound(armado, 256, 256);
    END
    SWITCH (tipo)
      CASE 1, 6:
        factor = 1;
        idp.ammo = 20;
      END
      CASE 2:
        factor = 1;
        idp.ammo = 200;
      END
      CASE 3, 7, 8:
        factor = 70;
        idp.ammo = 700;
      END
      CASE 4, 5:
        factor = 1;
        idp.ammo = 1;
      END
    END
    IF (!(tipo == 4 OR tipo == 5))
      text = write_int(panelfont, x, y, 4, &info);
    END
    info = idp.ammo / factor;
    WHILE (idp.vivo AND idp.ammo > 0 AND playing)
      FRAME;
      IF (key(Controls[idp.num].esp) OR idp.num == 3 AND mouse.left)
        idp.fase++;
      ELSE
        idp.fase = -1;
      END
      IF (idp.fase == 0)
        SWITCH (tipo)
          CASE 1:
            Disparo(idp, idp.rx, idp.ry, idp.dir);
            idp.ammo--;
            sound(tiro, 256, 256);
          END
          CASE 4:
            BombaH(idp, idp.rx, idp.ry, idp.dir);
            idp.ammo--;
          END
          CASE 5:
            Cerradura(idp.color);
            idp.ammo--;
          END
          CASE 6:
            FOR (z = 0; z < 30; z++)
              Traya(idp, rand(-5000, 5000), rand(10, 30), 10);
            END
            idp.ammo--;
            sound(escopeta, 256, 256);
          END
        END
      END
      IF (tipo == 3)
        IF (idp.fase > -1)
          FOR (z = 0; z < 20; z++)
            Traya(idp, rand(-30000, 30000), rand(10, 50), 1);
          END
          idp.ammo--;
          IF (audio == 0)
            audio = sound(straya, 256, 256);
          END
        ELSE
          IF (audio != 0)
            stop_sound(audio);
            audio = 0;
          END
        END
      END
      IF (tipo == 2 AND idp.fase % 20 == 0)
        sound(fusil, 256, 256);
        Rafaga(idp);
        idp.ammo -= 5;
      END
      IF (tipo == 7)
        IF (idp.fase > -1)
          IF (!k)
            k = 1;
            idp.vel -= 50;
            sound(turbo, 256, 256);
          END
          idp.ammo--;
        ELSE
          IF (k)
            k = 0;
            idp.vel += 50;
          END
        END
      END
      IF (tipo == 8)
        IF (idp.fase > -1)
          IF (!k)
            k = 1;
            i = get_id(type Jugador);
            WHILE (i)
              IF (idp.color != i.color)
                i.vel += 50;
              END
              i = get_id(type Jugador);
            END
            sound(lento, 256, 256);
          END
          idp.ammo--;
        ELSE
          IF (k)
            k = 0;
            i = get_id(type Jugador);
            WHILE (i)
              IF (idp.color != i.color)
                i.vel -= 50;
              END
              i = get_id(type Jugador);
            END
          END
        END
      END
      info = idp.ammo / factor;
    END
    IF (text != 0)
      delete_text(text);
    END
    IF (tipo == 7 AND k)
      idp.vel += 50;
    END
    IF (tipo == 8 AND k)
      i = get_id(type Jugador);
      WHILE (i)
        IF (idp.color != i.color)
          i.vel -= 50;
        END
        i = get_id(type Jugador);
      END
    END
    IF (audio != 0)
      stop_sound(audio);
    END
    idp.target = 0;
  END
END

PROCESS Cerradura(color)  // @8057
PRIVATE i, audio;
BEGIN
  vivo = 1;
  audio = sound(alarma, 256, 256);
  father = itlch;
  FOR (z = 0; z < 150; z++)
    IF (!(playing AND vivo > 0))
      BREAK;
    END
    FOR (i = 0; i < 5; i++)
      IF (!(playing AND vivo > 0))
        BREAK;
      END
      put_pixel(z + i * 150, 0, color);
      put_pixel(z + i * 150, 599, color);
      IF (i != 5)
        put_pixel(0, z + 150 * i, color);
        put_pixel(749, z + 150 * i, color);
      END
    END
    FRAME(120);
  END
  stop_sound(audio);
END

PROCESS Traya(idp, desv, vel, vivo)  // @8221
PRIVATE i, j;
BEGIN
  file = fotos;
  graph = 2;
  dir = idp.dir + desv;
  rx = idp.rx;
  ry = idp.ry;
  FOR (i = 0; i < 100 / idp.vel - 1; i++)
    rx += cos(dir) * vel;
    ry -= sin(dir) * vel;
    x = R(rx);
    y = R(ry);
    IF (x >= 749)
      rx -= 750000;
    END
    IF (x < 0)
      rx += 750000;
    END
    IF (y >= 599)
      ry -= 600000;
    END
    IF (y < 0)
      ry += 600000;
    END
    x = R(rx);
    y = R(ry);
  END
  WHILE (vivo > 0)
    WHILE (!playing)
      FRAME;
    END
    put_pixel(x, y, 0);
    vivo--;
    rx += cos(dir) * vel;
    ry -= sin(dir) * vel;
    x = R(rx);
    y = R(ry);
    IF (x >= 749)
      rx -= 750000;
    END
    IF (x < 0)
      rx += 750000;
    END
    IF (y >= 599)
      ry -= 600000;
    END
    IF (y < 0)
      ry += 600000;
    END
    x = R(rx);
    y = R(ry);
    IF (get_pixel(x, y) != 0 OR collision(type Banda) OR collision(type Guardaespaldas))
      vivo = 0;
    END
    put_pixel(x, y, 255);
    FRAME;
    i = get_id(type Jugador);
    WHILE (i)
      IF (abs(i.x - x) <= 1 AND abs(i.y - y) <= 1)
        i.vivo = 0;
        IF (idp == i)
          i.ridiculo = 1;
        END
        vivo = 0;
      END
      i = get_id(type Jugador);
    END
  END
  FOR (i = x - 1; i <= x + 1; i++)
    FOR (j = y - 1; j <= y + 1; j++)
      put_pixel(i, j, 0);
    END
  END
  FRAME;
END

PROCESS Rafaga(idp)  // @8707
PRIVATE balas[6], i;
BEGIN
  FOR (i = 0; i < 5; i++)
    balas[i] = Traya(idp, 0, 5, 120);
    FRAME(100);
  END
  WHILE (vivo > 0 AND playing)
    vivo = 5;
    FOR (i = 0; i < 5; i++)
      IF (balas[i])
        IF (balas[i].vivo == 0)
          balas[i] = 0;
          vivo--;
        END
      END
    END
    FRAME;
  END
  FOR (i = 0; i < 5; i++)
    IF (balas[i])
      balas[i].vivo = 0;
    END
  END
END

PROCESS Disparo(idp, rx, ry, angle)  // @8880
PRIVATE ax, ay, px, py, i, j, listo, k, pasos=5;
BEGIN
  region = 1;
  file = fotos;
  graph = 5;
  x = R(rx);
  y = R(ry);
  listo = 0;
  WHILE (!listo)
    WHILE (!playing)
      FRAME;
    END
    FOR (k = 0; k < pasos; k++)
      rx += cos(angle);
      ry -= sin(angle);
      x = R(rx);
      y = R(ry);
      IF (x >= 749)
        rx -= 750000;
      END
      IF (x < 0)
        rx += 750000;
      END
      IF (y >= 599)
        ry -= 600000;
      END
      IF (y < 0)
        ry += 600000;
      END
      x = R(rx);
      y = R(ry);
      IF (collision(type Jugador) OR collision(type Item) OR collision(type Banda) OR collision(type Guardaespaldas))
        listo = 1;
      END
      FOR (i = 0; i < 10; i++)
        get_real_point(i, &px, &py);
        IF (get_pixel(LX(px), LY(py)) != 0)
          listo = 1;
          BREAK;
        END
      END
      FRAME(0);
    END
    FRAME;
  END
  sound(explosion, 256, rand(270, 330));
  Puf();
  FOR (i = px - 5; i < px + 5; i++)
    FOR (j = py - 5; j < py + 5; j++)
      put_pixel(LX(i), LY(j), 0);
    END
  END
  i = get_id(type Jugador);
  WHILE (i)
    IF (i.vivo AND abs(i.x - LX(px)) < 6 AND abs(i.y - LY(py)) < 6)
      i.vivo = 0;
      IF (father == i)
        i.ridiculo = 1;
      END
    END
    i = get_id(type Jugador);
  END
  i = get_id(type Item);
  WHILE (i)
    IF ((abs(i.x - LX(px)) < 16 OR abs(i.x - LX(px)) > 734) AND (abs(i.y - LY(py)) < 16 OR abs(i.y - LY(py)) > 584))
      i.vivo -= 50;
      IF (i.vivo < 0)
        i.vivo = 0;
      END
    END
    i = get_id(type Item);
  END
END

PROCESS BombaH(idp, rx, ry, angle)  // @9414
PRIVATE ax, ay, px, py, i, j, listo;
BEGIN
  sound(bombava, 256, 256);
  region = 1;
  file = fotos;
  graph = 4;
  rx += cos(angle) * 2;
  ry -= sin(angle) * 2;
  x = R(rx);
  y = R(ry);
  listo = 0;
  WHILE (!listo)
    WHILE (!playing)
      FRAME;
    END
    FRAME;
    rx += cos(angle) * 2;
    ry -= sin(angle) * 2;
    x = R(rx);
    y = R(ry);
    IF (x >= 750)
      rx -= 750000;
    END
    IF (x < 0)
      rx += 750000;
    END
    IF (y >= 600)
      ry -= 600000;
    END
    IF (y < 0)
      ry += 600000;
    END
    x = R(rx);
    y = R(ry);
    IF (collision(type Jugador) OR collision(type Item) OR collision(type Banda) OR collision(type Guardaespaldas))
      BREAK;
    END
    FOR (i = 1; i <= 20; i++)
      get_real_point(i, &px, &py);
      IF (get_pixel(LX(px), LY(py)) != 0)
        listo = 1;
        BREAK;
      END
    END
    i = collision(type BombaH);
    IF (i)
      graph = 0;
      Megaboom((x + i.x) / 2, (y + i.y) / 2, 120);
      signal(i, s_kill);
      signal(id, s_kill);
      FRAME;
    END
  END
  get_real_point(21, &x, &y);
  Devastacion(x, y);
  FOR (i = x - 60; i < x + 60; i++)
    FOR (j = y - 60; j < y + 60; j++)
      IF (fget_dist(i, j, x, y) <= 60)
        put_pixel(LX(i), LY(j), 0);
      END
    END
  END
  i = get_id(type Jugador);
  WHILE (i)
    rx = abs(i.x - x);
    ry = abs(i.y - y);
    IF (i.vivo AND (rx < 50 OR rx > 700) AND (ry < 50 OR ry > 550))
      i.vivo = 0;
      IF (idp == i)
        i.ridiculo = 1;
      END
    END
    i = get_id(type Jugador);
  END
  i = get_id(type Item);
  WHILE (i)
    IF ((abs(i.x - x) < 70 OR abs(i.x - x) > 680) AND (abs(i.y - y) < 70 OR abs(i.y - y) > 530))
      signal(i, s_kill);
    END
    i = get_id(type Item);
  END
  i = get_id(type Guardaespaldas);
  WHILE (i)
    IF ((abs(i.x / 1000 - x) < 70 OR abs(i.x / 1000 - x) > 680) AND (abs(i.y / 1000 - y) < 70 OR abs(i.y / 1000 - y) > 530))
      signal(i, s_kill);
    END
    i = get_id(type Guardaespaldas);
  END
END

FUNCTION Megaboom(x, y, radio)  // @10101
PRIVATE d, i, j;
BEGIN
  sound(holocausto, 256, 256);
  Devastacion(x, y);
  FROM z = 1 TO 20;
    dir = rand(0, 360000);
    d = rand(30, radio - 50);
    Devastacion(x + cos(dir) * d / 1000, y - sin(dir) * d / 1000);
  END
  fade(200, 200, 200, 100);
  FRAME(200);
  FOR (i = x - radio; i < x + radio; i++)
    FOR (j = y - radio; j < y + radio; j++)
      IF (fget_dist(i, j, x, y) <= radio)
        put_pixel(LX(i), LY(j), 0);
      END
    END
  END
  FRAME;
  i = get_id(type Jugador);
  WHILE (i)
    IF (i.vivo AND fget_dist(x, y, i.x, i.y) <= radio)
      i.vivo = 0;
    END
    i = get_id(type Jugador);
  END
  i = get_id(type Item);
  WHILE (i)
    IF (fget_dist(x, y, i.x, i.y) <= radio)
      signal(i, s_kill);
    END
    i = get_id(type Item);
  END
  i = get_id(type Guardaespaldas);
  WHILE (i)
    IF ((abs(i.x / 1000 - x) < radio OR abs(i.x / 1000 - x) > 750 - radio) AND (abs(i.y / 1000 - y) < radio OR abs(i.y / 1000 - y) > 600 - radio))
      signal(i, s_kill);
    END
  END
  i = get_id(type Guardaespaldas);
  fade(100, 100, 100, 7);
END

FUNCTION Devastacion(x, y)  // @10498
BEGIN
  sound(explosion, 256, 256);
  z = -10;
  _Dev(x, y);
  IF (x < 100)
    _Dev(x + 750, y);
    IF (y < 100)
      _Dev(x, y + 600);
      _Dev(x + 750, y + 600);
    ELSE
      IF (y > 500)
        _Dev(x, y - 600);
        _Dev(x + 750, y - 600);
      END
    END
  ELSE
    IF (x > 650)
      _Dev(x - 750, y);
      IF (y < 100)
        _Dev(x, y + 600);
        _Dev(x - 750, y + 600);
      ELSE
        IF (y > 500)
          _Dev(x, y - 600);
          _Dev(x - 750, y - 600);
        END
      END
    ELSE
      IF (y < 100)
        _Dev(x, y + 600);
      ELSE
        IF (y > 500)
          _Dev(x, y - 600);
        END
      END
    END
  END
END

PROCESS _Dev(x, y)  // @10708
BEGIN
  size = 150;
  father = itlch;
  region = 1;
  file = boom;
  FOR (graph = 1; graph < 40; graph++)
    FRAME(150);
  END
END

PROCESS Bandas()  // @10759
BEGIN
  FOR (z = 1; z <= 6; z++)
    get_point(fotos, 207, z, &x, &y);
    IF (x + y > 0)
      IF (z % 2 == 0)
        Banda(x, y, 90000, 0);
      ELSE
        Banda(x, y, 0, 0);
      END
    END
  END
END

PROCESS Banda(x, y, angle, fase)  // @10839
PRIVATE m, TC=200, TA=200, TI=30, TT, tio;
BEGIN
  m = fase;
  TT = TC + TA + 2 * TI;
  file = fotos;
  graph = 30;
  region = 1;
  WHILE (playing)
    m++;
    SWITCH (m % TT)
      CASE 0..TC - 1:
        graph = 30;
      END
      CASE TC..TC + TI - 1:
        graph = 30 + (m % TT - TC) * 10 / TI;
      END
      CASE TC + TI..TC + TI + TA - 1:
        graph = 39;
      END
      CASE TC + TI + TA..TT - 1:
        graph = 39 - (m % TT - TC - TI - TA) * 10 / TI;
      END
    END
    tio = collision(type Jugador);
    WHILE (tio)
      tio.vivo = tio.escudo > 0;
      tio = collision(type Jugador);
    END
    FRAME;
  END
  xput(file, graph, x, y, angle, size, flags, region);
END

PROCESS Guerra()  // @11075
PRIVATE k, x2, y2;
BEGIN
  WHILE (playing)
    IF (rand(0, 200) == 1)
      k = rand(0, 1);
      get_point(fotos, 206, 1 + 2 * k, &x, &y);
      get_point(fotos, 206, 2 + 2 * k, &x2, &y2);
      dir = fget_angle(x, y, x2, y2);
      rx = x * 1000;
      ry = y * 1000;
      FOR (z = 0; z < 30; z++)
        Traya(id, rand(-5000, 5000), rand(10, 30), 10);
      END
      sound(explosion, 256, 256);
    END
    FRAME;
  END
END

PROCESS Mano()  // @11213
PRIVATE zona, resta=100, ax=800, ay=600, audio;
BEGIN
  file = fotos;
  graph = 7;
  region = 1;
  x = 800;
  y = 600;
  WHILE (playing)
    IF (resta <= 0)
      stop_sound(audio);
      audio = 0;
      IF (rand(0, 1))
        IF (rand(0, 1))
          zona = 0;
        ELSE
          zona = rand(1, 30);
        END
      END
      ax = 0;
      ay = 0;
      resta = 100;
      IF (zona != 0)
        get_point(fotos, 205, zona, &ax, &ay);
        ax += rand(-20, 20);
      END
    END
    flags = (collision(type Jugador) != 0) * 4;
    IF (zona != 0)
      IF (fget_dist(x, y, ax, ay) < 4)
        IF (audio == 0)
          audio = sound(torno, 256, 256);
        END
        resta--;
        x += rand(-3, 3);
        y += rand(-3, 3);
        put_pixel(x, y, 0);
      ELSE
        IF (audio != 0)
          stop_sound(audio);
          audio = 0;
        END
        xadvance(fget_angle(x, y, ax, ay), 6);
      END
    ELSE
      IF (audio != 0)
        stop_sound(audio);
        audio = 0;
      END
      xadvance(fget_angle(x, y, 800, 600), 6);
      resta--;
    END
    FRAME;
  END
  xput(file, graph, x, y, angle, size, flags, region);
  stop_sound(audio);
END

PROCESS Portal()  // @11504
BEGIN
  bocas[0] = Boca(0);
  bocas[1] = Boca(1);
  WHILE (playing)
    FRAME;
  END
END

FUNCTION LejosDeSalidas(x, y)  // @11540
PRIVATE i, j;
BEGIN
  FROM i = 0 TO 1;
    FROM j = 0 TO 1;
      IF (abs(50 + i * 650 - x) <= 40 AND abs(50 + j * 500 - y) <= 40)
        RETURN(0);
      END
    END
  END
  RETURN(1);
END

PROCESS Boca(num)  // @11629
PRIVATE sujeto, salida, dist=16;
BEGIN
  REPEAT
    x = rand(10, 739);
    y = rand(10, 589);
  UNTIL (LejosDeSalidas(x, y));
  file = boom;
  graph = rand(100, 129);
  FRAME;
  salida = father.bocas[1 - num];
  LOOP
    WHILE (!playing)
      FRAME;
    END
    graph++;
    IF (graph > 129)
      graph = 100;
    END
    sujeto = collision(type Jugador);
    WHILE (sujeto)
      sound(wc, 256, 256);
      sujeto.x = salida.x + cos(sujeto.dir) * dist / 1000;
      sujeto.y = salida.y - sin(sujeto.dir) * dist / 1000;
      sujeto.rx = salida.x * 1000 + cos(sujeto.dir) * dist;
      sujeto.ry = salida.y * 1000 - sin(sujeto.dir) * dist;
      sujeto = collision(type Jugador);
    END
    sujeto = collision(type Disparo);
    WHILE (sujeto)
      sujeto.x = salida.x + cos(sujeto.angle) * 15 / 1000;
      sujeto.y = salida.y - sin(sujeto.angle) * 15 / 1000;
      sujeto.rx = salida.x * 1000 + cos(sujeto.angle) * 15;
      sujeto.ry = salida.y * 1000 - sin(sujeto.angle) * 15;
      sujeto = collision(type Disparo);
    END
    sujeto = get_id(type Traya);
    WHILE (sujeto)
      IF (get_dist(sujeto) < 18)
        put_pixel(sujeto.x, sujeto.y, 0);
        sujeto.x = salida.x + cos(sujeto.dir) * 20 / 1000;
        sujeto.y = salida.y - sin(sujeto.dir) * 20 / 1000;
        sujeto.rx = salida.x * 1000 + cos(sujeto.dir) * 20;
        sujeto.ry = salida.y * 1000 - sin(sujeto.dir) * 20;
      END
      sujeto = get_id(type Traya);
    END
    sujeto = collision(type BombaH);
    WHILE (sujeto)
      sound(wc, 256, 256);
      sujeto.x = salida.x + cos(sujeto.dir) * dist / 1000;
      sujeto.y = salida.y - sin(sujeto.dir) * dist / 1000;
      sujeto.rx = salida.x * 1000 + cos(sujeto.dir) * dist;
      sujeto.ry = salida.y * 1000 - sin(sujeto.dir) * dist;
      sujeto = collision(type BombaH);
    END
    sujeto = collision(type Guardaespaldas);
    WHILE (sujeto)
      sound(wc, 256, 256);
      sujeto.x = salida.x * 1000 + cos(sujeto.dir) * (dist + 7);
      sujeto.y = salida.y * 1000 - sin(sujeto.dir) * (dist + 7);
      sujeto = collision(type Guardaespaldas);
    END
    FRAME;
  END
END

FUNCTION LX(x)  // @12291
BEGIN
  WHILE (x < 0)
    x += 750;
  END
  x %= 750;
  RETURN(x);
END

FUNCTION LY(y)  // @12323
BEGIN
  WHILE (y < 0)
    y += 600;
  END
  y %= 600;
  RETURN(y);
END

