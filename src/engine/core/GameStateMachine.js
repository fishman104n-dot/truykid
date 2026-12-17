/**
 * Finite State Machine for Match Lifecycle (State Pattern).
 * Prevents stuck states between Boot -> Preloading -> Playing -> Paused -> Ended.
 */
export const GameStates = Object.freeze({
  IDLE: 'idle',
  PRELOADING: 'preloading',
  PLAYING: 'playing',
  PAUSED: 'paused',
  ENDED: 'ended',
});

export class GameStateMachine {
  constructor(eventBus, initialState = GameStates.IDLE) {
    this.bus = eventBus;
    this.state = initialState;
  }

  is(state) {
    return this.state === state;
  }

  transition(nextState, meta = {}) {
    if (this.state === nextState) return false;
    const prev = this.state;
    this.state = nextState;
    this.bus?.emit('engine:state', { prev, next: nextState, meta });
    return true;
  }
}
