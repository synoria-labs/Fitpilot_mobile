import React from 'react';
import { BlockTimerModal, type BlockTimerCopy, type BlockTimerModalProps } from './BlockTimerModal';

const COPY: BlockTimerCopy = {
  running: 'Bloque cardio en curso',
  done: 'Objetivo completado',
  captionDone: 'Tiempo restante agotado',
  finishLabel: 'Finalizar bloque',
  helperRunning: 'El tiempo real ejecutado se guardará al finalizar.',
  helperDone: 'Puedes cerrar el bloque cuando termines.',
};

/** Cuenta atrás de un bloque de cardio continuo. */
export const CardioTimerModal: React.FC<BlockTimerModalProps> = (props) => (
  <BlockTimerModal {...props} copy={COPY} />
);

export default CardioTimerModal;
