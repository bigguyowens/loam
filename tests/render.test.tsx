// @vitest-environment jsdom

/**
 * Render tests for the small client components that fire side effects.
 *
 * These exist because of two bugs that reached production. Both were the
 * same shape: a component that was supposed to run on page load, and did
 * not, with nothing failing anywhere. The funnel recorded nothing for four
 * days because the tracker sat behind `{session && ...}`, and checkout_start
 * logged a value of zero because the effect ran before the cart had
 * hydrated. Neither was caught by a passing test suite of 37 tests, because
 * nothing in it ever rendered a component.
 *
 * No @testing-library here: React 19 ships `act`, and createRoot plus a
 * container is the whole harness. jsdom is the one devDependency added.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";

// Hoisted so the vi.mock factory below can reach it - vi.mock is lifted to
// the top of the file, above any plain const.
const cart = vi.hoisted(() => ({ spy: vi.fn(), hydrated: false }));

/**
 * Deliberately hands back a NEW clearCart function on every render.
 *
 * That is what the real provider does. It useMemos its context value on
 * `state`, and calling clearCart dispatches CLEAR_CART, which changes
 * `state`, which rebuilds the value, which gives clearCart a new identity.
 * Since that identity is in the effect's dependency array, the effect re-runs
 * - so without the once-only ref guard the component clears, re-renders,
 * clears again, and never settles. A render loop, not just a double clear.
 *
 * An earlier version of this mock returned one stable function. The effect's
 * deps then never changed, the effect never re-ran, and the test passed
 * happily with the ref guard deleted. It was testing nothing.
 */
vi.mock("@/context/cart-context", () => ({
  useCart: () => ({
    hydrated: cart.hydrated,
    clearCart: () => cart.spy(),
  }),
}));

import { ClearCartOnPaid } from "@/components/clear-cart-on-paid";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  cart.spy = vi.fn();
  cart.hydrated = false;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const render = (ui: React.ReactElement) => act(() => { root.render(ui); });

describe("ClearCartOnPaid", () => {
  it("does not touch the cart before it has hydrated", () => {
    cart.hydrated = false;
    render(<ClearCartOnPaid />);
    // This is the checkout_start bug in miniature. Clearing here would be
    // undone moments later when localStorage loads, so the shopper would
    // keep a cart they already paid for.
    expect(cart.spy).not.toHaveBeenCalled();
  });

  it("clears the cart once the cart has hydrated", () => {
    cart.hydrated = true;
    render(<ClearCartOnPaid />);
    expect(cart.spy).toHaveBeenCalledTimes(1);
  });

  it("clears on the render after hydration finishes", () => {
    cart.hydrated = false;
    render(<ClearCartOnPaid />);
    expect(cart.spy).not.toHaveBeenCalled();

    cart.hydrated = true;
    render(<ClearCartOnPaid />);
    expect(cart.spy).toHaveBeenCalledTimes(1);
  });

  it("clears only once even though clearCart changes identity each render", () => {
    cart.hydrated = true;
    render(<ClearCartOnPaid />);
    render(<ClearCartOnPaid />);
    render(<ClearCartOnPaid />);
    // Each render hands the effect a different clearCart, so its deps change
    // every time and the effect is eligible to re-run every time. Only the
    // ref guard stops it. In the real app the re-render is caused by the
    // clear itself, so losing the guard means a loop that never settles.
    expect(cart.spy).toHaveBeenCalledTimes(1);
  });

  it("renders nothing visible", () => {
    cart.hydrated = true;
    render(<ClearCartOnPaid />);
    expect(container.textContent).toBe("");
  });
});
