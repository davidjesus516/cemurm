Feature: Inventory and Equipment Loans
  As an academy that lends and borrows instruments and sound equipment
  I want every asset, loan and return recorded
  So that who holds what, where it went, and in what condition it came back is never a memory game

  ──────────────────────────────────────────────
  OWNED AND LENT-IN ASSETS (S17)
  ──────────────────────────────────────────────

  Scenario: An externally lent asset records its lender
    Given the Iglesia Nueva Jerusalén lends its sound plant for an event in "El Palito"
    When administration registers the loan
    Then the asset reads as external with lender "Iglesia Nueva Jerusalén"
    And it sits in the same catalogue as the academy's own assets

  Scenario: An asset already on loan cannot be lent again
    Given the academy's powered speaker is currently on loan
    When someone tries to lend it to another destination
    Then the request is refused
    And the original loan remains the only one

  ──────────────────────────────────────────────
  LOANS IN MOTION
  ──────────────────────────────────────────────

  Scenario: A loan records destination branch and transport responsible
    Given a representative lends a sound system for an event in "Agua Blanca"
    When administration registers the loan
    Then it records the destination branch and who is responsible for moving it
    And the academy remains responsible for its safe transport, use and timely return

  Scenario: Handover and return capture the condition of the asset
    Given a loan of the powered speaker to branch "Durigua" is registered
    When it is handed over with its condition checklist
    And it is returned with the return checklist
    Then both checklists stay attached to the loan
    And the return can be compared against the handover

  ──────────────────────────────────────────────
  DAMAGE (S17) — recorded, never priced here: money is out of scope
  ──────────────────────────────────────────────

  Scenario: Damage on return becomes a recorded incident with its resolution
    Given the borrowed powered speaker returns with a fault
    When the return is registered
    Then an incident is opened on the loan describing the fault
    And its resolution is recorded in text as it progresses
    And no amount or cost field exists on the incident
