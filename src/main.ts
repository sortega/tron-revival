import { ScreenManager } from './screens/ScreenManager';
import { MainMenu } from './screens/MainMenu';
import { NetworkLobby } from './screens/NetworkLobby';
import { LocalSetup } from './screens/LocalSetup';
import { TronGame } from './game/TronGame';
import './screens/screens.css';
import { getLocale } from './i18n';
import { trackVisit } from './util/stats';

const app = document.querySelector<HTMLDivElement>('#app')!;

// Initialize screen manager
const screenManager = new ScreenManager(app);

// Set up screen factories
screenManager.setScreenFactories({
  mainMenu: (message) => new MainMenu(app, screenManager, message),
  localSetup: () => new LocalSetup(app, screenManager),
  networkLobby: (options) => new NetworkLobby(app, screenManager, options),
  game: (config, session, options) => new TronGame(app, screenManager, config, session, options),
});

// Start the app
screenManager.init();

// One visit, to nobody in particular (design/usage-stats.md)
trackVisit(getLocale());
