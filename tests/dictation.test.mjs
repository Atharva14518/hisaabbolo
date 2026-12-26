import test from "node:test";
import assert from "node:assert/strict";
import { dictatedVisit } from "../lib/dictation.mjs";
test("Marathi mixed visit keeps both amounts and attached customer suffixes", () => {
  const text = "रमेशला ₹500 उधार दिले आणि रमेशने माझा वापस 400 रुपये दिले";
  assert.deepEqual(
    dictatedVisit(text).map((r) => [r.customer_name, r.amount_inr, r.type]),
    [
      ["रमेश", "500", "udhaar"],
      ["रमेश", "400", "payment"],
    ],
  );
});
test("distinct customers and spoken amounts stay separate", () => {
  assert.deepEqual(
    dictatedVisit("रमेशला पाचशे उधार दिले आणि सुनीताने चारशे परत दिले").map((r) => [
      r.customer_name,
      r.amount_inr,
    ]),
    [
      ["रमेश", "500"],
      ["सुनीता", "400"],
    ],
  );
});
test("ambiguous amounts and absent names stay blank", () => {
  assert.equal(dictatedVisit("रमेशला ५०० किंवा ४०० उधार दिले")[0].amount_inr, "");
  assert.equal(dictatedVisit("₹400 परत दिले")[0].customer_name, "");
});
