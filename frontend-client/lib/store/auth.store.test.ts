import { beforeEach, describe, expect, it, vi } from "vitest";
import { AxiosError, AxiosHeaders } from "axios";

const getCurrentUser = vi.fn();
const logout = vi.fn();

vi.mock("@/lib/api/client", () => ({
  apiClient: {
    getCurrentUser: (...a: unknown[]) => getCurrentUser(...a),
    logout: (...a: unknown[]) => logout(...a),
    checkCartAvailability: vi.fn(),
  },
}));

const { useAuthStore } = await import("./auth.store");
const { useCartStore } = await import("./cart.store");

const unauthorized = () =>
  new AxiosError("401", "ERR_BAD_REQUEST", undefined, undefined, {
    status: 401,
    statusText: "Unauthorized",
    data: {},
    headers: {},
    config: { headers: new AxiosHeaders() },
  });

const cartLine = {
  item: { id: "q1", name: "Part", category: { id: "c", name: "C" }, finalPrice: 0 },
  quantity: 1,
  price: 0,
} as never;

describe("session probe", () => {
  beforeEach(() => {
    getCurrentUser.mockReset();
    logout.mockReset().mockResolvedValue({});
    useCartStore.setState({ items: [cartLine] });
  });

  it("keeps a guest's cart when nobody is signed in", async () => {
    useAuthStore.setState({ user: null, sessionState: "unknown" });
    getCurrentUser.mockRejectedValue(unauthorized());
    await useAuthStore.getState().fetchUser();
    expect(useAuthStore.getState().sessionState).toBe("anonymous");
    expect(useCartStore.getState().items).toHaveLength(1);
  });

  it("logs out and clears the cart when a signed-in session ends", async () => {
    useAuthStore.setState({ user: { id: "u1", email: "a@b.c", name: "A" } as never, sessionState: "authenticated" });
    getCurrentUser.mockRejectedValue(unauthorized());
    await useAuthStore.getState().fetchUser();
    expect(useAuthStore.getState().user).toBeNull();
    expect(useCartStore.getState().items).toHaveLength(0);
  });

  const stubStorage = (seen: boolean) => {
    const m = new Map<string, string>(seen ? [["montra.session-seen", "1"]] : []);
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => m.get(k) ?? null,
      setItem: (k: string, v: string) => void m.set(k, v),
      removeItem: (k: string) => void m.delete(k),
    });
  };

  it("does not POST /auth/logout for a visitor who never had a session", async () => {
    stubStorage(false);
    useAuthStore.setState({ user: null, sessionState: "unknown" });
    getCurrentUser.mockRejectedValue(unauthorized());
    await useAuthStore.getState().fetchUser();
    expect(logout).not.toHaveBeenCalled();
  });

  it("still clears a dead cookie when this browser had a session before", async () => {
    stubStorage(true);
    useAuthStore.setState({ user: null, sessionState: "unknown" });
    getCurrentUser.mockRejectedValue(unauthorized());
    await useAuthStore.getState().fetchUser();
    expect(logout).toHaveBeenCalledTimes(1);
  });
});
