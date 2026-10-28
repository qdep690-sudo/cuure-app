/**
 * Client-side serviceability contract. Run with:  npm run test:serviceability  (from frontend/)
 *
 * The backend is the authority on whether a location is serviceable; these tests pin down that the
 * client (a) never sends unusable coordinates, (b) sends the same request for GPS and Places picks,
 * and (c) treats every failure mode as "not serviceable" instead of letting the user through.
 */
import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import {
  NOT_SERVING_MESSAGE,
  PICK_A_RESULT_MESSAGE,
  VERIFY_FAILED_MESSAGE,
  checkLocationServiceability,
  hasValidCoordinates,
} from "./serviceability";
import type { GeoPoint } from "./location";

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

type Captured = { url: string; body: any };

function mockFetch(status: number, body: unknown, captured?: Captured[]) {
  globalThis.fetch = (async (url: any, init?: any) => {
    captured?.push({ url: String(url), body: init?.body ? JSON.parse(init.body) : undefined });
    return {
      ok: status >= 200 && status < 300,
      status,
      json: async () => body,
    } as Response;
  }) as typeof fetch;
}

const MANIPAL: GeoPoint = { lat: 12.3498094, lng: 76.6601978, label: "Manipal Hospital", source: "google" };

describe("hasValidCoordinates", () => {
  it("accepts real, in-range coordinates", () => {
    assert.equal(hasValidCoordinates({ lat: 12.3, lng: 76.6 }), true);
    assert.equal(hasValidCoordinates({ lat: -90, lng: 180 }), true);
  });

  it("rejects missing, NaN, infinite, out-of-range and string values", () => {
    for (const bad of [
      {},
      { lat: 12.3 },
      { lng: 76.6 },
      { lat: NaN, lng: 76.6 },
      { lat: 12.3, lng: Infinity },
      { lat: 91, lng: 76.6 },
      { lat: 12.3, lng: -181 },
      { lat: "12.3" as any, lng: "76.6" as any },
    ]) {
      assert.equal(hasValidCoordinates(bad as any), false, JSON.stringify(bad));
    }
  });
});

describe("checkLocationServiceability", () => {
  it("does not call the backend for missing/invalid coordinates", async () => {
    const calls: Captured[] = [];
    mockFetch(200, { serviceable: true, status: "serviceable" }, calls);
    const outcome = await checkLocationServiceability({ label: "somewhere", source: "google" });
    assert.deepEqual(outcome, { status: "invalid", message: PICK_A_RESULT_MESSAGE });
    assert.equal(calls.length, 0);
  });

  it("serviceable only when the backend says so explicitly", async () => {
    mockFetch(200, { serviceable: true, status: "serviceable", zone: "mysuru", zone_label: "Mysuru" });
    assert.deepEqual(await checkLocationServiceability(MANIPAL), { status: "serviceable" });
  });

  it("shows the exact not-serving message when the backend says no", async () => {
    mockFetch(200, { serviceable: false, status: "not_serviceable", message: "x" });
    assert.deepEqual(await checkLocationServiceability(MANIPAL), {
      status: "not_serviceable",
      message: NOT_SERVING_MESSAGE,
    });
    assert.equal(NOT_SERVING_MESSAGE, "We are not serving in this area yet.");
  });

  it("an ambiguous 200 (serviceable true but wrong status) is not serviceable", async () => {
    mockFetch(200, { serviceable: true });
    const outcome = await checkLocationServiceability(MANIPAL);
    assert.equal(outcome.status, "not_serviceable");
  });

  it("maps a backend coordinate rejection to a validation message", async () => {
    mockFetch(400, { status: "invalid_coordinates", message: "Latitude must be a finite number." });
    const outcome = await checkLocationServiceability(MANIPAL);
    assert.deepEqual(outcome, { status: "invalid", message: "Latitude must be a finite number." });
  });

  it("a network failure is an error, never serviceable", async () => {
    globalThis.fetch = (async () => {
      throw new TypeError("Network request failed");
    }) as typeof fetch;
    assert.deepEqual(await checkLocationServiceability(MANIPAL), {
      status: "error",
      message: VERIFY_FAILED_MESSAGE,
    });
  });

  it("a backend 500/503 is an error, never serviceable", async () => {
    for (const status of [500, 503]) {
      mockFetch(status, { detail: "boom" });
      const outcome = await checkLocationServiceability(MANIPAL);
      assert.equal(outcome.status, "error", `HTTP ${status}`);
    }
  });

  it("GPS and Google Places selections send the same coordinates to the same endpoint", async () => {
    const calls: Captured[] = [];
    mockFetch(200, { serviceable: true, status: "serviceable" }, calls);
    await checkLocationServiceability({ ...MANIPAL, source: "google" });
    await checkLocationServiceability({ ...MANIPAL, source: "gps" });
    assert.equal(calls.length, 2);
    assert.equal(calls[0].url, calls[1].url);
    assert.ok(calls[0].url.endsWith("/providers/check-serviceability"));
    assert.equal(calls[0].body.lat, calls[1].body.lat);
    assert.equal(calls[0].body.lng, calls[1].body.lng);
    assert.equal(calls[0].body.source, "google_places");
    assert.equal(calls[1].body.source, "current_location");
  });
});
