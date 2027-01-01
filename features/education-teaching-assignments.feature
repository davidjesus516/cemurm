Feature: Education Teaching Assignments
  As an instructor
  I want to hand specific work to the students I teach and see who has finished it
  So that a course is something I can follow up on instead of publishing and hoping

  ──────────────────────────────────────────────
  STUDENTS IN A COURSE
  ──────────────────────────────────────────────

  Scenario: A student sees the course they are enrolled in
    Given Lucia is enrolled in the course "Guitar Fundamentals" at "Academia Musical"
    When Lucia opens her courses
    Then "Guitar Fundamentals" is listed
    And she can open every exercise in it

  Scenario: Enrolment is per course
    Given Lucia is enrolled in "Guitar Fundamentals"
    And Lucia is not enrolled in "Rhythm Studies"
    When Lucia tries to open "Rhythm Studies"
    Then it is not on her course list
    And she cannot open it

  ──────────────────────────────────────────────
  AN INSTRUCTOR HANDS OUT WORK
  ──────────────────────────────────────────────

  Scenario: An instructor gives one exercise to one student
    Given instructor "Pedro" teaches the course "Guitar Fundamentals" at "Academia Musical"
    And Lucia is enrolled in "Guitar Fundamentals"
    When Pedro gives Lucia the exercise "Bridge of Canción Cambio"
    Then that exercise is on Lucia's learning path as work to do
    And Pedro can see that he gave it to Lucia and when

  Scenario: Work given to a student is offered even when earlier exercises are not done
    Given Lucia is enrolled in "Guitar Fundamentals"
    And "Verse of Canción Z" is still "Locked" for Lucia
    When Pedro gives Lucia the exercise "Bridge of Canción Cambio"
    Then "Bridge of Canción Cambio" is available to Lucia straight away
    And "Verse of Canción Z" stays "Locked"

  Scenario: Work can only be given to a student in that course
    Given instructor "Pedro" teaches "Guitar Fundamentals" at "Academia Musical"
    And Sofia is not enrolled in "Guitar Fundamentals"
    When Pedro tries to give Sofia the exercise "Bridge of Canción Cambio"
    Then the request is refused
    And Sofia is told she is not enrolled in this course

  Scenario: An instructor from another organization cannot hand out work
    Given the course "Guitar Fundamentals" belongs to "Academia Musical"
    And "Orquesta Ciudad Norte" is a different organization
    When an instructor of "Orquesta Ciudad Norte" tries to give work in "Guitar Fundamentals"
    Then the request is refused
    And the course is not revealed to them

  Scenario: An instructor can take back work the student has not started
    Given Pedro gave Lucia the exercise "Bridge of Canción Cambio"
    And Lucia has not started it
    When Pedro takes that work back
    Then it is no longer on Lucia's learning path as work to do
    And Pedro's record of what he handed out shows it as withdrawn

  ──────────────────────────────────────────────
  THE STUDENT COMPLETES THE WORK
  ──────────────────────────────────────────────

  Scenario: The student completes work and it records as done
    Given Pedro gave Lucia the exercise "Bridge of Canción Cambio"
    And Lucia has opened it and is working on it
    When Lucia completes it
    Then it shows "Completed" on her learning path
    And her own XP and her own streak count the day, as education-student-progress defines them

  Scenario: Work given to one student does not appear for another
    Given instructor "Pedro" teaches "Guitar Fundamentals" with Lucia and Sofia both enrolled
    When Pedro gives Lucia the exercise "Bridge of Canción Cambio"
    Then it does not appear on Sofia's learning path
    And Sofia can still work through the course in the course's own order

  ──────────────────────────────────────────────
  WHAT THE INSTRUCTOR SEES
  ──────────────────────────────────────────────

  Scenario: The instructor sees who is done and who is not
    Given instructor "Pedro" teaches "Guitar Fundamentals" with Lucia and Sofia both enrolled
    And Lucia completed the exercise "Bridge of Canción Cambio"
    And Sofia has not started it
    When Pedro opens that exercise in the course
    Then he sees Lucia as done and Sofia as not done
    And he can see which of his students have not started the course at all

  Scenario: A completion made offline reaches the instructor only after it syncs
    Given Pedro gave Lucia the exercise "Bridge of Canción Cambio"
    And Lucia completes it with no connection
    When Lucia reconnects
    Then the completion syncs
    And when Pedro next opens the course it shows as done for Lucia
    And it is not shown as done before that sync

  ──────────────────────────────────────────────
  VISIBILITY BOUNDARIES
  ──────────────────────────────────────────────

  Scenario: The instructor sees course work, not the student's own activity
    Given instructor "Pedro" teaches Lucia in "Guitar Fundamentals"
    And Lucia has practice sessions, a streak, an XP total, and a daily goal of her own
    When Pedro opens what Lucia has done in the course
    Then he sees which exercises she completed and when
    And he does not see her practice sessions, their durations, her streak, her XP, or her daily goal

  Scenario: A student's private note on an exercise stays private
    Given Lucia wrote a private note on the exercise "Bridge of Canción Cambio"
    When Pedro opens that exercise in the course
    Then he sees that Lucia completed it
    And he does not see Lucia's note
    And the note stays visible to Lucia alone

  ──────────────────────────────────────────────
  EVALUATION TEMPLATE, PASS MARK, RUBRIC (levantamiento Voces Que Se Unen, S9-S10)
  ──────────────────────────────────────────────

  Scenario: A chair inherits the academy's evaluation template by default
    Given the academy template is four evaluations of 25 points with a pass mark of 65
    And Pedro opens the grading of "Piano I"
    Then "Piano I" starts from that template
    And Pedro can adjust its cuts and weightings for his chair without changing the academy template

  Scenario: Reaching the pass mark approves the chair
    Given Lucia scored 20, 18, 22 and 15 in "Piano I"
    When the period of "Piano I" closes
    Then her total reads 75
    And "Piano I" is recorded as approved for her

  Scenario: Falling below the pass mark repeats the chair, keeping the history
    Given Tomas scored 15, 12, 18 and 10 in "Lenguaje Musical I"
    When the period of "Lenguaje Musical I" closes
    Then his total reads 55
    And "Lenguaje Musical I" is recorded as not approved for him
    And he does not advance to the next level of that chair
    And the scores stay in his history for the repetition

  Scenario: A teacher override before closure changes the consequence, never the computed score
    Given Tomas scored a total of 55 in "Lenguaje Musical I"
    And the period of "Lenguaje Musical I" is still open
    And any medical report is held separately as restricted evidence, not in the academic result
    When Pedro overrides the not-approved consequence with the written non-clinical reason "approved academic recovery plan"
    Then the total still reads 55
    And the chair consequence reads approved by override, with only that non-clinical reason, Pedro's name and date in the academic result
    When the period closes
    Then the result and its snapshot freeze the total of 55, approved-by-override consequence, non-clinical reason, author and date
    And neither the academic result nor its snapshot contains the medical report, diagnosis or clinical details

  Scenario: A teacher cannot edit an evaluation result after closure
    Given Tomas's total of 55 closed as not approved in "Lenguaje Musical I" and was captured in the period snapshot
    When Pedro tries to change that closed result to approved by override with a non-clinical written reason
    Then the request is refused and no exception is recorded
    And the frozen score and consequence still read 55 and not approved in both the result and its snapshot

  Scenario: After closure an exception is a separate audited decision, never an edit
    Given Tomas's total of 55 closed as not approved when the period of "Lenguaje Musical I" closed
    When direction records a post-closure exception with a non-clinical written administrative reason
    Then the closed result and its snapshot still read 55 and not approved
    And a separate audited exception carries the excepted consequence, non-clinical reason, author and date
    And neither the exception nor the frozen academic result or snapshot contains medical evidence or clinical details

  Scenario: Each evaluation carries a qualitative rubric beside its score
    Given Pedro grades Lucia's second evaluation of "Piano I"
    When he records its score
    Then he also records the rubric criteria: punctuality, home study habit, instrumental execution and technical precision
    And each criterion carries its valuation and he can add a free observation
    And the rubric and observation stay in Lucia's history with the score
