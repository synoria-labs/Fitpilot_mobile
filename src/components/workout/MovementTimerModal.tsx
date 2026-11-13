import React from 'react';
import { BlockTimerModal, type BlockTimerCopy, type BlockTimerModalProps } from './BlockTimerModal';

type MovementTimerModalProps = BlockTimerModalProps & {
  /** 'hold' labels it as a strength set held in seconds (plank) instead of a movement block. */
  kind?: 'movement' | 'hold';
};

const COPY: Record<'movement' | 'hold', BlockTimerCopy> = {
  movement: {
    running: 'Bloque de movimiento en curso',
    done: 'Tiempo cumplido',
    captionDone: 'Tiempo objetivo completado',
    finishLabel: 'Finalizar bloque',
  },
  hold: {
    running: 'Sostén la posición',
    done: 'Tiempo cumplido',
    captionDone: 'Tiempo objetivo completado',
    finishLabel: 'Finalizar serie',
  },
};

/** Cuenta atrás de un bloque de movilidad o de una serie sostenida. */
export const MovementTimerModal: React.FC<MovementTimerModalProps> = ({ kind = 'movement', ...props }) => (
  <BlockTimerModal {...props} copy={COPY[kind]} />
);

export default MovementTimerModal;
