Feature: Education Follow-Up, Student History and Representatives
  As an organization following each student's process
  I want structured follow-up cards on one shared history
  So that every teacher continues from what the previous one recorded

  ──────────────────────────────────────────────
  STRUCTURED FOLLOW-UP CARDS (S12)
  ──────────────────────────────────────────────

  Scenario: A follow-up card carries the five guided fields
    Given instructor "Pedro" teaches Lucia in "Piano I"
    When Pedro writes Lucia's March follow-up card
    Then the card shows her strengths, a difficulty, a point to improve, a practice recommendation and a general observation
    And "triplets are hard for her; 10 minutes daily with a metronome at 60" is recorded as the recommendation

  Scenario: The next teacher reads the shared chronological history
    Given Pedro recorded follow-up cards for Lucia across "Piano I"
    And instructor "Ana" now teaches Lucia in "Piano II"
    When Ana opens Lucia's history
    Then she sees Pedro's cards in chronological order with period, chair and author
    And she can filter them by chair or teacher without losing the full timeline

  ──────────────────────────────────────────────
  THE REPRESENTATIVE ROLE (S1) — lands with the H8 permission catalog
  ──────────────────────────────────────────────

  Scenario: A representative follows every student linked to them and no one else
    Given Maria holds the representative role in "Academia Musical"
    And she is linked to her children Lucia and Tomas
    When Maria opens her linked students
    Then she sees Lucia's and Tomas's attendance, grades, progress and follow-up cards
    And an absence shows to her as justified or unjustified, with its attached document closed
    And she cannot open any other student's record

  Scenario: Two representatives can follow the same student independently
    Given Maria and Lucia's father are both linked to Lucia as representatives
    Then each of them sees Lucia's record under their own account
    And unlinking one of them does not remove the other's access

  Scenario: A representative cannot write in the academic record
    Given Maria is linked to Lucia as a representative
    When she tries to change a grade, edit a follow-up card, move a session or attach a justification document to an absence
    Then every one of those requests is refused
    And Lucia's record is unchanged

  Scenario: Accepting the learning agreement is an acknowledgement, not a write
    Given Maria is linked to Lucia as a representative
    And the "Piano I" learning agreement awaits acceptance
    When Maria accepts it from her own account
    Then the acceptance is recorded with her name and date
    And the agreement's content and Lucia's record are unchanged by the acceptance

  ──────────────────────────────────────────────
  COORDINATION MARKER (S15)
  ──────────────────────────────────────────────

  Scenario: The adaptation marker is minimal and restricted
    Given a student needs a ground-floor classroom
    When direction records it
    Then the marker reads "requires adaptation" with the short note "ground-floor classroom"
    And only direction and that student's assigned teachers can see it
    And no diagnosis or medical detail is stored anywhere in the record
