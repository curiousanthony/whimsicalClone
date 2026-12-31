import "./app.css";
import { mount } from "svelte";
import App from "./App.svelte";
import { installPointerCursor } from "./lib/pointerCursor";

installPointerCursor();

const target = document.getElementById("app");
if (!target) throw new Error("#app missing");

export default mount(App, { target });
