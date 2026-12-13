# Process catalogue

Status: IDEAS, 2026-12-11. A list of processes a B2B firm like this one could run in the tool, to show what the process engine can do. Nothing in this file is agreed or built except the three processes marked Built. It is not part of version 1.0 and does not change any rule. A process is only built after its own spec, like `10-process-types.md`.

Like the rest of the spec, this describes behaviour only.

## Purpose

The engine of `08` and `10` is generic: a process is a model (a trigger, ordered stages, a template of tasks), and every model looks and behaves the same way. This catalogue lists the processes a sales and delivery firm usually needs, grouped by the life of a customer, each with a short and a long description. It is meant for people who want to see the potential of the tool, and as a pool of ideas to build from.

A possible later step is a read-only sample page in the tool that shows these processes by group, with the short description always visible and the long one on request. It is not decided and not built.

## How to read an entry

- **Status:** `Built` means the process exists in the tool, with its spec. `Idea` means it is only described here.
- **Short:** one sentence that says what the process is for.
- **Long:** a short paragraph that says what happens, by whom, and what is checked.
- Names, triggers and tasks of an Idea are placeholders. Some need something the engine does not have yet: a start on a date or another event (renewal, stalled deal, monthly billing run), an approval outcome (pricing and discount approval), or a process that does not belong to an opportunity (employee onboarding, GDPR request, the people processes). `10-process-types.md` lists these as out of scope.
- Billing processes assume that the tool coordinates the work and does not hold invoices. A deal is priced as time and material, fixed price, or a hybrid of hours plus a margin and AI spend plus a margin.

## Win the deal

### Lead qualification
- **Status:** Idea
- **Short:** Check every new opportunity the same way before investing time.
- **Long:** When an opportunity is created, the owner checks fit, budget, timing and decision maker against a standard list. The result decides whether it moves to Qualified or is closed early.

### Discovery and scoping
- **Status:** Idea
- **Short:** Capture the customer's need together with a technical colleague.
- **Long:** Sales and a technical colleague hold a discovery session and write down the problem, the constraints and a rough scope. The output feeds the estimate and the proposal.

### Security questionnaire and NDA
- **Status:** Idea
- **Short:** Get the customer's security and confidentiality paperwork done on time.
- **Long:** Sales collects the questionnaire and the NDA, assigns the answers to the right experts, and a second person reviews them before they go back. Nothing is sent without sign-off, and the deadline is tracked.

### RFP response
- **Status:** Decided, not built (`processes/process-rfp-response.md`)
- **Short:** Give a tender an owner, deadlines and reviewers.
- **Long:** An RFP flag on the opportunity starts it with the deadlines of the tender. A panel of at least two decides whether to bid, then the questions are asked, the response is written in sections, reviewed by someone else and its price approved, and submitted. A presentation follows when the customer invites the firm.

### Proposal review
- **Status:** Built (`processes/process-proposal-review.md`)
- **Short:** Have a second person check a proposal before it goes to the customer.
- **Long:** The owner writes the proposal and estimates effort and price. Someone other than the owner reviews it, and only then is it sent and followed up.

### Pricing and discount approval
- **Status:** Idea
- **Short:** Protect margin before a quote goes out.
- **Long:** When a quote falls outside the standard rates or discount limits, the owner requests approval with the reasoning. A manager approves or rejects it, and the decision is recorded.

### Pricing model and estimate
- **Status:** Idea
- **Short:** Choose time and material, fixed price or hybrid, and cost it up front.
- **Long:** The team picks the pricing model and estimates hours and AI spend. For a fixed price it sets the margin and a risk buffer, and for a hybrid the markups on hours and on AI spend.

### Stalled deal re-engagement
- **Status:** Idea
- **Short:** Pick up deals that have gone quiet.
- **Long:** When an open deal has had no next action for a set time, the owner is asked to re-engage. They contact the customer, set a new next action or close the deal.

### Lost deal follow-up
- **Status:** Built (`processes/process-lost-deal-follow-up.md`)
- **Short:** Learn from a lost deal and keep the relationship warm.
- **Long:** The owner thanks the customer and asks for feedback, and the team holds an internal debrief. The feedback is noted on the opportunity and a next action is set to get back in touch.

## Start the work

### Contract and signature
- **Status:** Idea
- **Short:** Make sure nothing starts without a signed contract.
- **Long:** Legal and sales prepare the contract from the agreed proposal, the customer reviews and signs it, and the signed copy is filed. The project start waits for this.

### Customer credit check
- **Status:** Idea
- **Short:** Agree payment terms before the first invoice.
- **Long:** For a new customer, finance checks creditworthiness and proposes terms. Sales confirms them with the customer, and the result is stored on the company.

### Project start
- **Status:** Built (`processes/process-project-start.md`)
- **Short:** Turn a won deal into a running project.
- **Long:** The owner announces the win, registers a new customer for invoicing, confirms the dates and picks the employees. The contract and set-up are prepared, the kickoff is held and the project is handed over to the delivery lead.

## Deliver and bill

### Change request
- **Status:** Idea
- **Short:** Price extra scope instead of absorbing it.
- **Long:** The project lead records the request, the team assesses the effort, and sales prices it and gets the customer's agreement. The contract is amended and the extra work is invoiced.

### Milestone invoice
- **Status:** Idea
- **Short:** Bill a fixed-price deal when a milestone is reached.
- **Long:** When a milestone is delivered, the project lead confirms it and finance prepares the invoice for the agreed amount. A second person checks it before it is sent.

### Monthly billing run
- **Status:** Idea
- **Short:** Turn hours and AI spend into an approved invoice.
- **Long:** Each month the hours and the AI spend of a project are collected and the markups applied. The project lead approves the statement and finance invoices it.

### Budget burn review
- **Status:** Idea
- **Short:** Spot early that a fixed price is being used up.
- **Long:** At set points, actual hours and AI spend are compared with the estimate and the progress made. If the burn is too high, the lead decides on a change request, a change of plan or a warning to the customer.

### Invoice dispute and credit note
- **Status:** Idea
- **Short:** Resolve a contested invoice with a clear trail.
- **Long:** The customer's objection is logged, the lead and finance investigate, and an outcome is agreed with the customer. If the invoice was wrong, a credit note is issued.

### Payment follow-up
- **Status:** Idea
- **Short:** Chase overdue invoices in a fixed order.
- **Long:** Finance sends a reminder, then calls, and then escalates to the account owner. The outcome and any promised date are recorded.

## Close and grow

### Project close-out
- **Status:** Idea
- **Short:** Close a project properly: final invoice, lessons learned, staff released.
- **Long:** The lead confirms delivery, finance sends the final invoice and the team records the lessons learned. The employees are released for new work and the customer is thanked.

### Customer feedback
- **Status:** Idea
- **Short:** Ask for feedback at the right moment.
- **Long:** After delivery, the account owner sends a short survey or holds a call. The answers are noted on the company and anything actionable becomes a task.

### Upsell after completion
- **Status:** Idea
- **Short:** Let a finished project open the next conversation.
- **Long:** The account owner reviews what was delivered and what the customer still needs. They plan a follow-up conversation and, if there is interest, create a new opportunity.

### Renewal and account review
- **Status:** Idea
- **Short:** Review contracts and the relationship before they lapse.
- **Long:** Ahead of the end date, the account owner reviews usage, satisfaction and open issues with the customer. Terms are renegotiated and a renewal or an exit is agreed.

## Internal and compliance

### Employee onboarding
- **Status:** Idea
- **Short:** Get a new colleague productive quickly.
- **Long:** HR and the manager prepare accounts, equipment and a plan for the first weeks. The person's skills and level are recorded so they can be staffed.

### GDPR request
- **Status:** Idea
- **Short:** Answer a request to export or delete a person's data.
- **Long:** The request is logged and the identity is checked. The data is found, exported or removed, and the confirmation is sent within the legal deadline.

## People and teams

### Employee evaluation
- **Status:** Idea
- **Short:** Hold a periodic review with agreed goals.
- **Long:** The employee writes a self-assessment and the manager adds theirs. They meet, agree goals and the outcome is recorded.

### Skills and level review
- **Status:** Idea
- **Short:** Keep skills and levels 1 to 4 accurate for staffing.
- **Long:** The employee and the manager review the skills against evidence, and a second reviewer signs off any change of level. The staffing pick list then uses the updated levels.

### 360 feedback
- **Status:** Idea
- **Short:** Collect input from colleagues, reviewed before it is shared.
- **Long:** The employee picks colleagues, who give feedback. A reviewer checks and summarises it before it is shared.

### Team retrospective
- **Status:** Idea
- **Short:** Let the team reflect after a project and feed lessons back.
- **Long:** After a project ends, the team meets to discuss what worked and what did not. The actions are assigned and fed into the project close-out.

## Out of scope

Building any process marked Idea, the sample page in the tool, editing the catalogue in the application, and any rule. Each process that is built gets its own spec first.
