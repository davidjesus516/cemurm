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
    And an absence shows to her only as justified or unjustified; she cannot view or download its separate restricted medical report
    And any absence reason visible in the academic result or its snapshots is non-clinical, never medical evidence or clinical detail
    And she cannot open any other student's record

  Scenario: Two representatives can follow the same student independently
    Given Maria and Lucia's father are both linked to Lucia as representatives
    Then each of them sees Lucia's record under their own account
    And unlinking one of them does not remove the other's access

  Scenario: A representative cannot write in the academic record
    Given Maria is linked to Lucia as a representative
    And Lucia has an unjustified absence with no report attached
    When Maria tries to change a grade, edit a follow-up card or move a session
    And she separately tries to attach a medical report and to mark the absence justified without attaching a report
    Then each request is refused immediately
    And Lucia's academic record and snapshots are unchanged: the absence still reads unjustified with no administrative reason
    And no restricted medical report was attached

  Scenario: Accepting the learning agreement is the representative's only write
    Given Maria is linked to Lucia as a representative
    And the "Piano I" learning agreement awaits acceptance
    When Maria accepts it from her own account
    Then an acknowledgement is added for that version with her name and date
    And neither the agreement's content nor Lucia's academic record changes
    When Maria tries to edit her acknowledgement
    Then the request is refused and the original name and date remain unchanged

  ──────────────────────────────────────────────
  COORDINATION MARKER (S15)
  ──────────────────────────────────────────────

  Scenario: The adaptation marker is minimal and restricted
    Given a student needs a ground-floor classroom
    When direction records it
    Then the marker reads "requires adaptation" with the short operational note "ground-floor classroom"
    And only direction and that student's assigned teachers can see it
    And the marker, coordination reports, academic results and snapshots contain no diagnosis or clinical detail
    And a medical report, if supplied to justify an absence, stays separate as restricted evidence accessible only to the session teacher and responsible academic administrator
