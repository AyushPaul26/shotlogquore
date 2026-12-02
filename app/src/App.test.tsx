import { renderToStaticMarkup } from "react-dom/server";
import { expect, test } from "vitest";
import { App } from "./App";

test("shows the pending diana deployment", () => {
  const page = renderToStaticMarkup(<App />);

  expect(page).toContain("Quantum experiments,");
  expect(page).toMatch(/role="status">Deployment on QoreChain diana is pending\./);
  expect(page).toContain("Find a run");
});
