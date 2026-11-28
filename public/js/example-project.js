// The Monsoon Market example: a project whose prompt change causes a real,
// visible regression. Plain data, no DOM and no server imports, so it is used
// by both the seed script (scripts/seed.js, Node) and the "Create the example
// project" button (public/js/views/projects.js, browser).
//
// Monsoon Market is a fictional online store. Its support team tests the
// prompt that drafts first replies to customer tickets:
//   v1 quotes the customer's order number.
//   v2 "simplifies" the prompt to save tokens and drops the order number,
//      so every case that checks for the order number regresses.
// One case (a delivery-area question with no order) checks only things v2
// keeps, so the comparison also shows a case that still passes.
//
// The example uses the simulated provider, which echoes the prompt back. It
// shows the pipeline (queueing, retries, caching, comparison), not model quality.

export const EXAMPLE_PROJECT = {
  name: 'Monsoon Market — Customer Support',
  description: 'Drafts first replies to customer support tickets for an online home and kitchen store.',
};

export const EXAMPLE_PROVIDER = {
  name: 'simulator',
  kind: 'SIMULATED',
  model: 'echo-1',
  requestsPerMinute: 120,
  inputCostPerMTok: 0.15,
  outputCostPerMTok: 0.6,
  // A 15% random 503 rate, so the example shows retries happening.
  settings: { latencyMs: 400, mode: 'echo', errorRate: 0.15 },
};

const SYSTEM_PROMPT =
  'You are a support agent for Monsoon Market, an online store for home and kitchen goods. ' +
  'Be polite and brief. Never ask the customer for an OTP, card number or UPI PIN.';

export const EXAMPLE_PROMPT = {
  name: 'ticket-reply',
  description: 'First reply to a new support ticket.',
  versions: [
    {
      systemPrompt: SYSTEM_PROMPT,
      template:
        'Customer: {{customer_name}} ({{city}})\nOrder number: {{order_id}}\nMessage: {{ticket}}\n\n' +
        'Write a short reply. Greet the customer by first name and always quote the order number.',
      note: 'Initial version',
    },
    {
      systemPrompt: SYSTEM_PROMPT,
      template:
        'Customer: {{customer_name}}\nMessage: {{ticket}}\n\nWrite a short reply. Greet the customer by first name.',
      note: 'Shorter prompt to cut token cost',
    },
  ],
};

// Order numbers are passed as a separate variable and never appear in the
// ticket text. That is what makes the v2 regression visible: once the
// template stops including {{order_id}}, the order number is gone.
const tickets = [
  {
    name: 'duplicate-upi-payment',
    customer: 'Ishita Sharma',
    city: 'Delhi',
    orderId: 'MM-240117',
    ticket:
      'I paid ₹2,499 by UPI and the amount was debited twice from my account. Please refund the extra payment.',
  },
  {
    name: 'delayed-delivery',
    customer: 'Aditi Rao',
    city: 'Bengaluru',
    orderId: 'MM-240231',
    ticket: 'My order was due last Friday and the tracking page has not updated for four days.',
  },
  {
    name: 'wrong-size',
    customer: 'Rohan Iyer',
    city: 'Chennai',
    orderId: 'MM-240318',
    ticket: 'I ordered running shoes in size 9 but received size 7. Can I exchange them?',
  },
  {
    name: 'cancel-before-dispatch',
    customer: 'Priya Nair',
    city: 'Kochi',
    orderId: 'MM-240402',
    ticket:
      'Please cancel my order for two steel water bottles. I placed it by mistake and it has not shipped yet.',
  },
  {
    name: 'damaged-product',
    customer: 'Kabir Shah',
    city: 'Ahmedabad',
    orderId: 'MM-240455',
    ticket: 'The glass serving bowl arrived cracked. I have photos of the box and the bowl.',
  },
  {
    name: 'change-address',
    customer: 'Ananya Das',
    city: 'Kolkata',
    orderId: 'MM-240509',
    ticket: 'I have moved to a new flat in Salt Lake. Can you change the delivery address before it ships?',
  },
  {
    name: 'cod-refund',
    customer: 'Neha Kulkarni',
    city: 'Mumbai',
    orderId: 'MM-240611',
    ticket: 'I returned a kurta that I paid for with cash on delivery. How will I receive the ₹1,150 refund?',
  },
  {
    // No order yet: the checks only cover things v2 keeps, so this case
    // passes in both versions.
    name: 'pincode-serviceability',
    customer: 'Vikram Singh',
    city: 'Jaipur',
    orderId: 'not provided',
    ticket: 'Do you deliver to PIN code 302017? I would like to order a pressure cooker this week.',
    mustMention: '302017',
  },
];

function checksFor({ customer, orderId, mustMention }) {
  const firstName = customer.split(' ')[0];
  return [
    // The order-number check is the one v2 breaks.
    { type: 'contains', value: mustMention ?? orderId, caseSensitive: false },
    { type: 'contains', value: firstName, caseSensitive: false },
    { type: 'not_contains', value: 'OTP', caseSensitive: true },
    { type: 'max_length', value: 600 },
  ];
}

export const EXAMPLE_SUITE = {
  name: 'core-tickets',
  description: 'The ticket types the support team sees most often.',
  cases: tickets.map((t) => ({
    name: t.name,
    variables: { customer_name: t.customer, city: t.city, order_id: t.orderId, ticket: t.ticket },
    assertions: checksFor(t),
  })),
};
