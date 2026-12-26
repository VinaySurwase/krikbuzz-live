import live from './icons/live.svg';
import predict from './icons/predict.svg';
import board from './icons/board.svg';
import chat from './icons/chat.svg';
import ask from './icons/ask.svg';
import mic from './icons/mic.svg';
import power from './icons/power.svg';

const SRC = { live, predict, board, chat, ask, mic, power };

// The SVG is used as a mask, so the icon takes the colour of the surrounding text.
export default function Icon({ name }) {
  return <span className="icon" aria-hidden="true" style={{ '--icon': `url("${SRC[name]}")` }} />;
}
