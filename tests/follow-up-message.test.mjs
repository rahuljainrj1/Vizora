import test from "node:test";
import assert from "node:assert/strict";
import { followUpMessage, whatsappDraft, whatsappNumber } from "../lib/follow-up-message.ts";
import { salesAction } from "../lib/sales-action.ts";
import { reminderPreset } from "../lib/follow-ups.ts";

test("only explicit international numbers address a WhatsApp contact", () => {
  for (const phone of ["+91 98765-43210", "0091 (98765) 43210"]) assert.equal(whatsappNumber(phone), "919876543210");
  for (const phone of [null, "", "9876543210", "+0012", "+91 9999999999 ext 3"]) assert.equal(whatsappNumber(phone), "");
  const message = "Hello A&B\n₹2,500? #1";
  const url = new URL(whatsappDraft("9876543210", message));
  assert.equal(url.pathname, "/");
  assert.equal(url.searchParams.get("text"), message);
});

test("customer drafts use the sales stage and exclude private fields", () => {
  const session = {status:"active", sale_version: 0, customer_name:"Mira", title:"PRIVATE", note:"PRIVATE"};
  for (const [status, pattern] of [["draft", /preparing/], ["shared", /review the estimate/],
    ["changes_requested", /revised version/], ["accepted", /approving/]]) {
    const action = salesAction(session, undefined, {status});
    const message = followUpMessage({...session, action});
    assert.match(message, /^Hi Mira,/);
    assert.match(message, pattern);
    assert.doesNotMatch(message, /PRIVATE/);
  }
  assert.match(followUpMessage({...session, customer_name:null}), /^Hi, /);
});

test("tomorrow shortcut uses local 10 am across a year boundary", () => {
  assert.equal(reminderPreset("tomorrow", new Date(2026,11,31,23,50)), "2027-01-01T10:00");
});
