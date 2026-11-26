import { describe, it, expect } from "vitest";
import { initFlow, findReducer, toParams, stepNumber, type FindState } from "@/lib/findFlow";

const p = (s: string) => new URLSearchParams(s);

describe("initFlow", () => {
  it("opens a QR link straight on the result (certId or id)", () => {
    expect(initFlow(p("certId=PZ-1"))).toMatchObject({ step: "result", certId: "PZ-1" });
    expect(initFlow(p("id=PZ-1"))).toMatchObject({ step: "result", certId: "PZ-1" });
  });
  it("restores the name step with program and query", () => {
    expect(initFlow(p("program=abc&q=ali"))).toEqual({ step: "name", programId: "abc", query: "ali", certId: "" });
  });
  it("restores 'all programs' as programId null", () => {
    expect(initFlow(p("program=all"))).toMatchObject({ step: "name", programId: null });
  });
  it("restores the ID step", () => {
    expect(initFlow(p("mode=id"))).toMatchObject({ step: "id" });
  });
  it("starts on the program step with no params", () => {
    expect(initFlow(p(""))).toEqual({ step: "program", programId: null, query: "", certId: "" });
  });
});

describe("findReducer", () => {
  const start = initFlow(p(""));

  it("pickProgram moves to the name step", () => {
    expect(findReducer(start, { type: "pickProgram", id: "abc" })).toMatchObject({ step: "name", programId: "abc" });
    expect(findReducer(start, { type: "pickProgram", id: null })).toMatchObject({ step: "name", programId: null });
  });
  it("setQuery stores the query", () => {
    const s = findReducer(start, { type: "pickProgram", id: "abc" });
    expect(findReducer(s, { type: "setQuery", q: "ali" }).query).toBe("ali");
  });
  it("useId moves to the ID step, submitId to the result (trimmed)", () => {
    const id = findReducer(start, { type: "useId" });
    expect(id.step).toBe("id");
    expect(findReducer(id, { type: "submitId", certId: "  PZ-9 " })).toMatchObject({ step: "result", certId: "PZ-9" });
  });
  it("submitId with a blank ID stays put", () => {
    const id = findReducer(start, { type: "useId" });
    expect(findReducer(id, { type: "submitId", certId: "   " })).toEqual(id);
  });
  it("back walks the steps", () => {
    const name: FindState = { step: "name", programId: "abc", query: "ali", certId: "" };
    expect(findReducer(name, { type: "back" }).step).toBe("program");
    expect(findReducer({ ...name, step: "id" }, { type: "back" }).step).toBe("name");
    expect(findReducer({ ...name, step: "result", certId: "X" }, { type: "back" })).toMatchObject({ step: "id", certId: "" });
    expect(findReducer(start, { type: "back" })).toEqual(start);
  });
});

describe("toParams", () => {
  const cases: FindState[] = [
    { step: "program", programId: null, query: "", certId: "" },
    { step: "name", programId: "abc", query: "ali khan", certId: "" },
    { step: "name", programId: null, query: "", certId: "" },
    { step: "id", programId: "abc", query: "", certId: "" },
    { step: "result", programId: null, query: "", certId: "PZ-1" },
  ];
  it.each(cases)("round-trips %o", (s) => {
    expect(initFlow(toParams(s))).toEqual(s);
  });
  it("writes nothing for the first step", () => {
    expect(toParams(cases[0]).toString()).toBe("");
  });
});

describe("stepNumber", () => {
  it("maps steps to 1-3", () => {
    expect(stepNumber({ step: "program", programId: null, query: "", certId: "" })).toBe(1);
    expect(stepNumber({ step: "name", programId: null, query: "", certId: "" })).toBe(2);
    expect(stepNumber({ step: "id", programId: null, query: "", certId: "" })).toBe(2);
    expect(stepNumber({ step: "result", programId: null, query: "", certId: "X" })).toBe(3);
  });
});
