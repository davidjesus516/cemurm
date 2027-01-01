Feature: Education Sessions, Attendance and Make-Up Classes
  As an organization running courses
  I want sessions, attendance and make-up classes recorded against the academic period
  So that the weekly plan, who attended, and every recovered class are consultable

  ──────────────────────────────────────────────
  THE ACADEMIC PERIOD (S7)
  ──────────────────────────────────────────────

  Scenario: Offerings inherit the common dates of their period
    Given the academic period "2027-I" of "Academia Musical" runs from 2027-02-01 to 2027-07-24
    And the offering "Piano I" hangs from period "2027-I" with no dates of its own
    Then "Piano I" runs from 2027-02-01 to 2027-07-24

  Scenario: A branch may move its own dates without moving the period
    Given period "2027-I" runs from 2027-02-01 to 2027-07-24
    And branch "Durigua" declares its own start on 2027-02-15 for this period
    Then the Durigua offerings of "2027-I" start on 2027-02-15
    And the other branches keep 2027-02-01

  Scenario: Changing an active period is audited and a closed one is frozen
    Given period "2027-I" is active
    When administration shortens its end date
    Then the change is recorded with its author and date
    And once the period is closed its dates and results can no longer be edited
    And an exception after closure is a separate audited decision, never an edit to the closed result

  ──────────────────────────────────────────────
  TEACHER AVAILABILITY AS A GUIDE (S8)
  ──────────────────────────────────────────────

  Scenario: Scheduling outside declared availability warns but does not block
    Given instructor "Pedro" declared availability on Tuesday and Thursday only
    When the coordinator schedules his "Piano I" group on a Wednesday
    Then the schedule is saved
    And it carries a visible notice that it sits outside Pedro's declared availability
    And the notice records who decided it

  ──────────────────────────────────────────────
  ATTENDANCE (S11)
  ──────────────────────────────────────────────

  Scenario: The teacher marks present, late or absent per session
    Given Lucia and Sofia belong to the Tuesday session of "Piano I"
    When Pedro takes attendance for that session
    Then he can mark each student present, late or absent
    And Lucia arriving 15 minutes late is recorded as late

  Scenario: Lateness is recorded without penalty
    Given Lucia is marked late in three sessions of "Piano I"
    When her period record is computed
    Then the three late marks are visible
    And no score was deducted for them

  Scenario Outline: The session teacher or academic direction records an absence justification
    Given Tomas was absent from Pedro's Friday session of "Lenguaje Musical I"
    And Tomas's linked representative sees that the absence is unjustified
    When <actor> marks the absence justified <attachment> with the non-clinical administrative reason "family explanation received"
    Then the absence reads justified and its academic justification requires and records the non-clinical administrative reason, author and date
    And omitting any of those required fields is refused without changing the absence or its justification record
    And a medical report is optional and, when attached, is stored as separate restricted evidence
    And its snapshot retains the justified state and non-clinical reason, never the medical report, diagnosis or clinical details
    And any attached family report can be opened only by Pedro and the academic administrator responsible for the session
    And Tomas's representative sees only the justified state, cannot open the report and cannot mark the absence justified or attach evidence
    And no sanction or block follows automatically from either state

    Examples:
      | actor                                                  | attachment               |
      | Pedro, the session teacher                             | with a medical report    |
      | Pedro, the session teacher                             | without a medical report |
      | the academic administrator responsible for the session | with a medical report    |
      | the academic administrator responsible for the session | without a medical report |

  ──────────────────────────────────────────────
  SUSPENDED SESSIONS AND MAKE-UPS (S13)
  ──────────────────────────────────────────────

  Scenario: A suspended session is made up as a linked session
    Given Pedro suspends the Tuesday session of "Piano I"
    When the make-up is agreed with the families outside the system
    And Pedro records it for Thursday online
    Then the Tuesday session reads suspended
    And a Thursday session exists linked to it as its make-up, modality online

  Scenario: An in-person make-up records its day and room
    Given the Tuesday session of "Piano I" was suspended and no online agreement was reached
    When direction confirms the branch hall for Saturday
    And Pedro records the make-up there
    Then the make-up session shows modality in-person, its date and its room
    And it stays linked to the suspended session it recovers
