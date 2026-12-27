'use strict';

/* global Monogatari, monogatari */

/**
 * =============================================================================
 * This is the file where you should put all your custom JavaScript code,
 * depending on what you want to do, there are 3 different places in this file
 * where you can add code.
 *
 * 1. Outside the $_ready function: At this point, the page may not be fully
 *    loaded yet, however you can interact with Monogatari to register new
 *    actions, components, labels, characters, etc.
 *
 * 2. Inside the $_ready function: At this point, the page has been loaded, and
 *    you can now interact with the HTML elements on it.
 *
 * 3. Inside the init function: At this point, Monogatari has been initialized,
 *    the event listeners for its inner workings have been registered, assets
 *    have been preloaded (if enabled) and your game is ready to be played.
 *
 * You should always keep the $_ready function as the last thing on this file.
 * =============================================================================
 * */

const { $_ready, $_ } = Monogatari;

// 1. Outside the $_ready function:

// How much the engine tells you while you make your game: error dialogs, and a
// step-by-step log in the browser's console. Before you release your game,
// remove the engine/debug/debug.js line from index.html: then only errors and
// warnings reach the console. Set this to 0 to turn everything off.
monogatari.debug.level(5);

// Sends an event to Google Analytics when it is configured (js/google.js).
// Safe to call any time: it does nothing when Analytics is not set up.
const track = (eventName, parameters = {}) => {
  const google = window.monogatariGoogle;

  if (google && typeof google.track === 'function') {
    google.track(eventName, parameters);
  }
};

$_ready(() => {
  // 2. Inside the $_ready function:

  // Register the analytics listeners before init(): the engine fires its
  // "didInit" event while monogatari.init() is still running.

  // The engine finished setting up: the player reached the game.
  monogatari.on('didInit', () => {
    track('game_launch', {
      'game_name': monogatari.setting('Name'),
      'game_version': monogatari.setting('Version'),
    });
  });

  // A game was started or loaded from a save slot.
  monogatari.on('didLoadGame', () => {
    track('game_start', {
      'scene': monogatari.state('scene') || 'none',
    });
  });

  // Every statement that runs in the script fires this event with the action
  // that handled it, so scenes, choices and the end of the game are tracked
  // from here.
  monogatari.on('didRunAction', (event) => {
    const action = event.detail && event.detail.action;
    const id = action && action.constructor && action.constructor.id;

    switch (id) {
      case 'Scene': {
        const statement = Array.isArray(action._statement)
          ? action._statement.join(' ')
          : String(action._statement ?? '');

        // The Scene action's statement is "show scene <asset> with ...".
        const scene = statement.replace(/^show\s+scene\s+/i, '').split(' ')[0] || '';

        track('scene_change', { 'scene': scene });
        break;
      }

      case 'Choice':
        track('choice_presented', {
          'options': Object.keys(action.options ? action.options() : {}).length,
        });
        break;

      case 'End':
        track('game_end', {
          'label': monogatari.state('label'),
          'step': monogatari.state('step'),
        });
        break;
    }
  });

  // The engine records which option was chosen in the "answeredChoice" state,
  // so a state update is the moment to send the choice_made event.
  monogatari.on('didUpdateState', (event) => {
    const { oldState, newState } = event.detail || {};

    if (!oldState || !newState) {
      return;
    }

    const previous = oldState.answeredChoice;
    const current = newState.answeredChoice;

    if (current && (!previous || previous.option !== current.option || previous.step !== current.step)) {
      track('choice_made', {
        'option': current.option,
        'label': current.label,
        'step': current.step,
      });
    }
  });

  monogatari.init('#monogatari').then(() => {
    // 3. Inside the init function:

  });
});
