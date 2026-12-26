// A design to look at: the picture's facts are in words too.
import { expect, it } from "vitest";
import { screen } from "@testing-library/react";
import { ONE } from "@/test/fakeSamples";
import { renderWithProviders } from "@/test/renderApp";
import { DesignFlow } from "@/solve/DesignFlow";

it("says how busy each part is only when a run measured it, and which parts are in the light", async () => {
  const load = (util: number, more = {}) => ({ util, queue: 0, down: false, overloaded: false, ...more });
  const { unmount } = renderWithProviders(<DesignFlow design={ONE} label="live" measured={{ app: load(54) }} focus={["app"]} />);
  await screen.findAllByTestId("diagram-part");
  const app = () => screen.getAllByTestId("diagram-part")[ONE.nodes.findIndex((n) => n.id === "app")]!;
  expect(app()).toHaveTextContent("54%");
  expect(app()).toHaveAttribute("data-lit", "true");
  expect(screen.getAllByTestId("diagram-part").filter((p) => p.dataset.lit === "false")).toHaveLength(ONE.nodes.length - 1);
  unmount();
  const dead = renderWithProviders(<DesignFlow design={ONE} label="dead" measured={{ app: load(0, { down: true }) }} />);
  await screen.findAllByTestId("diagram-part");
  expect(app()).toHaveTextContent("down");
  dead.unmount();
  renderWithProviders(<DesignFlow design={ONE} label="still" />);
  await screen.findAllByTestId("diagram-part");
  expect(app()).not.toHaveTextContent("%");
  expect(app()).not.toHaveAttribute("data-lit");
});
