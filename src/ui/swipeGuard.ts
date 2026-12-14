// Quando il dito parte da qualcosa che scorre in orizzontale (caroselli, fila degli allenatori) o si sta trascinando
// una scheda, lo scorrimento per cambiare pagina/scheda non deve rubare il gesto.
export const swipeGuard = { block: false };
export const guardTouch = {
  onTouchStart: () => (swipeGuard.block = true),
  onTouchEnd: () => (swipeGuard.block = false),
  onTouchCancel: () => (swipeGuard.block = false),
};
/** scorrimento orizzontale deciso: abbastanza lungo e molto più orizzontale che verticale */
export const isSwipe = (dx: number, dy: number) => !swipeGuard.block && Math.abs(dx) > 30 && Math.abs(dx) > Math.abs(dy) * 2.5;
/** al rilascio: cambia solo se hai fatto un bel tratto, oppure un colpo veloce e deciso */
export const swipeDone = (dx: number, dy: number, vx: number, width: number) =>
  Math.abs(dx) > Math.abs(dy) * 2 && (Math.abs(dx) > Math.max(90, width * 0.28) || (Math.abs(vx) > 0.5 && Math.abs(dx) > 50));
