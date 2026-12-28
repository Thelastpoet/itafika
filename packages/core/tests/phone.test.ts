import { describe, expect, it } from "vitest";

import { phoneNumber } from "../src/index.js";

describe("phoneNumber", () => {
  it("reads the common ways to write a number", () => {
    for (const text of ["0722 000 000", "+254 722-000-000", "254722000000", "(0722) 000000"]) expect(phoneNumber(text), text).toBe("0722000000");
    expect(phoneNumber("020 222 0000")).toBe("0202220000");
  });

  it("refuses anything else", () => {
    for (const text of ["", "722000000", "0722", "call Asha", "0722000000 / 0733000000"]) expect(phoneNumber(text), text).toBeNull();
  });
});
