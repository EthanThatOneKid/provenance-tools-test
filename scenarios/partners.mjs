// About 2,700 made-up facts on 60 named partners, to grow the record to about 3,000.
// Every fact names its partner, so none of them contradicts a scenario's rule.
const NAMES = ("Norvik Halden Brightwell Castor Delmar Eastlake Fenwick Galloway Hartman Inverness Juniper Kestrel Lindgren Marlow Northgate Oakridge " +
  "Pemberton Quill Rosedale Stanton Thornbury Umbra Vantage Westbrook Yarrow Zephyr Ashford Bexley Corwin Dunmore Elmwood Farrow Glenmore Hollis " +
  "Ironside Jasper Kingsley Lockhart Merrick Nolan Orchard Prescott Quincy Radley Selwyn Tilbury Upton Verity Winslow Aldgate Birchall Cromwell " +
  "Dovetail Everley Foxglove Greystone Hawthorn Islington Jessop Kirkwall").split(" ");
// 156 more names, for a record of about 10,000 facts.
const MORE = "Alder Bracken Cinder Drayton Ember Fallow Garner Hazel Ingle Jarrow Kelder Linden Marsh".split(" ").flatMap((a) => "bury combe dale field ham ley mere port stead thorpe wick worth".split(" ").map((b) => a + b));
// n(a, b) picks a number from a to b.
const FACTS = [
  (p, n) => [`${p} allows ${n(2, 40)} requests at once.`, "It is in their guide."],
  (p, n) => [`${p} allows ${n(30, 900)} requests a minute.`, "Going over it gives errors for an hour."],
  (p, n) => [`A read from ${p} that times out is tried again ${n(2, 5)} times.`, "Reads change nothing."],
  (p) => [`An order to ${p} is not sent again after a timeout.`, "They can't tell a second order from the first."],
  (p, n) => [`Requests to ${p} time out after ${n(3, 60)} seconds.`, "Measured over a month."],
  (p, n) => [`Prices from ${p} are cached for ${n(5, 240)} minutes.`, "They change slowly."],
  (p) => [`Stock numbers from ${p} are never cached.`, "We sold goods they no longer had."],
  (p, n) => [`${p} rounds its prices to ${n(2, 5)} decimals.`, "Their invoices show it."],
  (p) => [`Amounts on invoices to ${p} are rounded to the nearest cent.`, "Their accounting program does the same."],
  (p) => [`Logs about ${p} keep the order number and no names.`, "It is enough to find an order."],
  (p) => [`The contact person at ${p} may be named in tickets.`, "They agreed to it."],
  (p, n) => [`${p} sends its files at ${n(1, 6)}:00.`, "Their night job ends then."],
  (p, n) => [`${p} is ${n(1, 9)} hours ahead of us.`, "Calls are planned around it."],
  (p, n) => [`${p} answers support questions within ${n(1, 5)} days.`, "It is in the contract."],
  (p, n) => [`The contract with ${p} ends in ${n(2027, 2031)}.`, "Legal keeps the original."],
  (p, n) => [`${p} gives ${n(1, 12)}% off orders over ${n(1, 9)},000 euros.`, "Purchasing asked for it."],
  (p) => [`${p} uses the metric system.`, "One order was in inches."],
  (p, n) => [`Files from ${p} hold up to ${n(5, 90)},000 rows.`, "Larger ones are split."],
  (p) => [`Files from ${p} are loaded one at a time.`, "They lock the same table."],
  (p, n) => [`${n(2, 9)} workers read the files from ${p}.`, "One was too slow."],
  (p) => [`${p} signs its webhooks.`, "The signature is checked first."],
  (p, n) => [`Webhooks from ${p} are kept for ${n(7, 90)} days.`, "It helps to look into problems."],
  (p) => [`${p} may send the same webhook twice.`, "The second one is ignored by its ID."],
  (p, n) => [`The test account at ${p} is emptied every ${n(2, 30)} days.`, "Tests create their own data."],
  (p) => [`${p} has no test account.`, "Tests use a fake client."],
  (p, n) => [`Product codes from ${p} have ${n(6, 14)} characters.`, "Shorter ones are filled with zeros."],
  (p) => [`${p} writes dates with the day first.`, "Two orders came a month late."],
  (p) => [`Photos from ${p} need a credit line.`, "The photographer asked for it."],
  (p, n) => [`Returns to ${p} are accepted for ${n(14, 90)} days.`, "It is in the contract."],
  (p, n) => [`${p} delivers within ${n(1, 15)} working days.`, "Measured over a year."],
  (p) => [`${p} does not deliver on Mondays.`, "Their trucks are serviced then."],
  (p, n) => [`The smallest order at ${p} is ${n(50, 900)} euros.`, "Smaller ones cost extra."],
  (p) => [`${p} is paid by bank transfer.`, "Cards cost them too much."],
  (p, n) => [`Invoices from ${p} are paid within ${n(10, 60)} days.`, "It is in the contract."],
  (p) => [`Email from ${p} goes to the purchasing inbox.`, "People leave, the inbox stays."],
  (p) => [`${p} changed its name last year.`, "Old invoices show the old one."],
  (p, n) => [`${n(1, 8)}% of goods from ${p} are sent back.`, "Counted last quarter."],
  (p) => [`Passwords for ${p} are in the team vault.`, "They were in a document before."],
  (p, n) => [`The access token of ${p} lasts ${n(1, 48)} hours.`, "It is renewed by a job."],
  (p) => [`Errors from ${p} are written in their own language.`, "We match on the code."],
  (p, n) => [`${p} counts tax at ${n(5, 25)}% on its own invoices.`, "It is their local rate."],
  (p) => [`${p} asks for one combined order a day.`, "Many small ones cost them time."],
  (p, n) => [`${p} keeps our data for ${n(1, 7)} years.`, "Their law asks for it."],
  (p) => [`${p} must be told before a price campaign.`, "They ran out of stock once."],
  (p, n) => [`${p} was reviewed with ${n(6, 10)} out of 10.`, "Purchasing reviews partners each year."],
];

/** partnerFacts returns the same facts every time, for up to 216 partners. */
export function partnerFacts(partners = 60) {
  let seed = 23;
  const n = (a, b) => a + ((seed = (seed * 48271) % 2147483647) % (b - a + 1));
  return [...NAMES, ...MORE].slice(0, partners).flatMap((p) => FACTS.map((f) => { const [text, reason] = f(p, n); return { by: "integrations team", about: `partners/${p.toLowerCase()}`, text, reason }; }));
}
