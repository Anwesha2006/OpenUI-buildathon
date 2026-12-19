import Game from "./game";
import { gameplayMedia } from "./page-media";

export default function Page() {
  return <Game media={gameplayMedia()} />;
}
