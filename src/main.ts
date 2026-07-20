import { createGameApp } from "./app/createGameApp";
import "./styles/base.css";
import "./styles/game-shell.css";
import "./styles/responsive.css";

const root = document.querySelector<HTMLElement>("#app");

if (root === null) {
  throw new Error("게임 루트 요소를 찾을 수 없습니다.");
}

const app = createGameApp(root);

if (import.meta.hot !== undefined) {
  import.meta.hot.dispose(() => app.destroy());
}
