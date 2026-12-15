Feature: Education Course Enrollment
  As an organization running courses for its members
  I want the organization to decide who is enrolled in a course
  So that a student's courses are set by their academy and not by whoever signs up first

  ──────────────────────────────────────────────
  WHO ENROLLS
  ──────────────────────────────────────────────

  Scenario: An org admin enrols a student in a course
    Given Lucia is a member of "Academia Musical"
    And the course "Guitar Fundamentals" belongs to "Academia Musical"
    When the org admin of "Academia Musical" enrols Lucia in "Guitar Fundamentals"
    Then Lucia is enrolled in "Guitar Fundamentals"
    And she can open every exercise in it

  Scenario: The org owner can enrol as well
    Given "Academia Musical" has an org owner
    And the course "Guitar Fundamentals" belongs to "Academia Musical"
    When the org owner enrols Sofia in "Guitar Fundamentals"
    Then Sofia is enrolled in "Guitar Fundamentals"

  Scenario: A branch admin enrols within their own branch
    Given the course "Guitar Fundamentals" belongs to branch "Sede Bogota" of "Academia Musical"
    And a branch admin is in charge of "Sede Bogota"
    When that branch admin enrols Lucia in "Guitar Fundamentals"
    Then Lucia is enrolled in "Guitar Fundamentals"

  Scenario: A branch admin cannot enrol outside their own branch
    Given the course "Guitar Fundamentals" belongs to branch "Sede Lima" of "Academia Musical"
    And a branch admin is in charge of "Sede Bogota"
    When that branch admin enrols Lucia in "Guitar Fundamentals"
    Then the request is refused
    And Lucia is not enrolled in "Guitar Fundamentals"

  Scenario: An instructor cannot enrol anybody
    Given instructor "Pedro" teaches "Guitar Fundamentals" at "Academia Musical"
    And Marco is a member of "Academia Musical"
    When Pedro enrols Marco in "Guitar Fundamentals"
    Then the request is refused
    And Marco is not enrolled
    And Pedro can still author the course and hand out work — he does not decide who is on its roster

  Scenario: A student cannot enrol themselves and the product offers no way to
    Given Lucia is a member of "Academia Musical"
    And Lucia is not enrolled in "Guitar Fundamentals"
    When Lucia tries to enrol herself in "Guitar Fundamentals"
    Then the request is refused
    And no "Join course" control is offered to her anywhere in the product
    And her course list says "You are not enrolled in any course" with no action attached

  ──────────────────────────────────────────────
  ENROLLMENT NEEDS SOMEONE WHO ALREADY BELONGS
  ──────────────────────────────────────────────

  Scenario: Only a member of the organization can be enrolled
    Given Diego holds no membership in "Academia Musical"
    And the course "Guitar Fundamentals" belongs to "Academia Musical"
    When the org admin enrols Diego in "Guitar Fundamentals"
    Then the request is refused and Diego is not enrolled
    And the roster of people who can be enrolled is the organization's own members

  Scenario: Someone who left the organization is not offered for enrolment
    Given Lucia was a member of "Academia Musical" and her membership is now "former"
    When the org admin opens the roster of people who can be enrolled
    Then Lucia is not in it
    And she cannot be enrolled in a course of "Academia Musical"

  Scenario: A person from another organization cannot be enrolled here
    Given Sofia is a member of "Orquesta Ciudad Norte"
    And the course "Guitar Fundamentals" belongs to "Academia Musical"
    When the org admin of "Academia Musical" tries to enrol Sofia in "Guitar Fundamentals"
    Then the request is refused
    And "Orquesta Ciudad Norte" is not revealed as a roster the admin could enrol from

  ──────────────────────────────────────────────
  THE ROLE IS PER COURSE
  ──────────────────────────────────────────────

  Scenario: The same person can be a student in one course and an instructor in another
    Given "Pedro" is an instructor at "Academia Musical"
    And he is an instructor of "Guitar Fundamentals"
    When the org admin enrols "Pedro" in "Rhythm Studies" as a student
    Then "Pedro" is a student in "Rhythm Studies"
    And "Pedro" is still an instructor in "Guitar Fundamentals"

  Scenario: An instructor of a course is enrolled with the instructor role
    Given the course "Guitar Fundamentals" belongs to "Academia Musical"
    When the org admin enrols "Pedro" in "Guitar Fundamentals" as an instructor
    Then "Pedro" is the instructor of "Guitar Fundamentals"
    And he can open the authoring surface of that course
    And the organization, not he, is what put him there

  Scenario: Changing the role in one course leaves the others alone
    Given "Pedro" is an instructor of "Guitar Fundamentals" and a student of "Rhythm Studies"
    When the org admin changes "Pedro" to a student in "Guitar Fundamentals"
    Then "Pedro" is a student in "Guitar Fundamentals"
    And his role in "Rhythm Studies" does not change

  ──────────────────────────────────────────────
  WITHDRAWING AND ENROLING AGAIN
  ──────────────────────────────────────────────

  Scenario: An org admin withdraws a student from a course
    Given Lucia is enrolled in "Guitar Fundamentals"
    When the org admin of "Academia Musical" withdraws Lucia from "Guitar Fundamentals"
    Then Lucia is no longer enrolled in "Guitar Fundamentals"
    And the course is not offered to her

  Scenario: A withdrawn student keeps the record of what they completed
    Given Lucia completed the exercise "Bridge of Canción Cambio" in "Guitar Fundamentals"
    When the org admin withdraws Lucia from "Guitar Fundamentals"
    Then the completion is still on record
    And the withdrawal does not erase it

  Scenario: A withdrawn student no longer sees the course as theirs
    Given Lucia was withdrawn from "Guitar Fundamentals"
    When Lucia opens her course list
    Then "Guitar Fundamentals" is not on it
    And she cannot open it

  Scenario: Enrolling again revives the one record instead of creating a second
    Given Lucia was withdrawn from "Guitar Fundamentals"
    When the org admin enrols Lucia in "Guitar Fundamentals" again
    Then she is enrolled in "Guitar Fundamentals" once
    And the course holds a single record of her, not two

  Scenario: Nobody but the organization can withdraw a student
    Given Lucia is enrolled in "Guitar Fundamentals"
    When Lucia tries to withdraw herself from "Guitar Fundamentals"
    Then the request is refused
    And she is still enrolled

  ──────────────────────────────────────────────
  WHAT THE ENROLMENT REVEALS
  ──────────────────────────────────────────────

  Scenario: An instructor sees the roster of the course he teaches
    Given instructor "Pedro" teaches "Guitar Fundamentals" with Lucia and Sofia both enrolled
    When Pedro opens the roster of "Guitar Fundamentals"
    Then he sees Lucia and Sofia on it
    And he can assign work to exactly those students and no other

  Scenario: Enrolling someone does not reveal their private activity
    Given Lucia has practice sessions, a streak, an XP total and a daily goal of her own
    And she wrote a private note on an exercise
    When the org admin opens what Lucia is enrolled in
    Then the admin sees the courses Lucia is enrolled in
    And not Lucia's practice sessions, their durations, her streak, her XP, her daily goal or her private note

  Scenario: An instructor from another organization sees no roster
    Given the course "Guitar Fundamentals" belongs to "Academia Musical"
    And "Orquesta Ciudad Norte" is a different organization
    When an instructor of "Orquesta Ciudad Norte" tries to open the roster of "Guitar Fundamentals"
    Then the request is refused and the roster is not revealed

  ──────────────────────────────────────────────
  REPEATED ENROLMENT
  ──────────────────────────────────────────────

  Scenario: Enrolling the same student twice leaves one enrolment
    Given Lucia is enrolled in "Guitar Fundamentals"
    When the org admin enrols Lucia in "Guitar Fundamentals" again
    Then there is still exactly one enrolment for Lucia in that course
    And the repeated request does not fail the operation that carried it

  ──────────────────────────────────────────────
  PENSUM PAIRING, AGE BANDS, PLACEMENT (levantamiento Voces Que Se Unen, S4-S6)
  ──────────────────────────────────────────────

  Scenario: Enrolling in a specialty suggests its general chair but does not block
    Given the course "Piano I" belongs to "Academia Musical"
    And its paired general chair for level I is "Lenguaje Musical I"
    When the org admin enrols Lucia in "Piano I" without "Lenguaje Musical I"
    Then Lucia is enrolled in "Piano I"
    And the enrolment carries a visible missing-pairing notice for "Lenguaje Musical I"

  Scenario: A second specialty of the same level does not duplicate the general chair
    Given Lucia is enrolled in "Piano I" and in "Lenguaje Musical I"
    And the course "Bateria I" belongs to "Academia Musical"
    When the org admin enrols Lucia in "Bateria I"
    Then Lucia is enrolled in "Bateria I"
    And she still has exactly one enrolment in "Lenguaje Musical I"

  Scenario: A child cannot enrol in a group for ages 12 and up
    Given Lucia is 9 years old
    And the group "Canto General" of "Academia Musical" admits ages 12 and up
    When the org admin tries to enrol Lucia in "Canto General"
    Then the request is refused and Lucia is not enrolled

  Scenario: A placement result enrols the student already at the assigned level
    Given Marco has three years of guitar experience
    And instructor "Pedro" recorded a placement for Marco at level II of "Guitarra"
    When the org admin enrols Marco following that placement
    Then Marco is enrolled in "Guitarra II"
    And the placement record shows its level, evaluator and date

  Scenario: Formalization at the branch is recorded on the enrolment
    Given Lucia is enrolled in "Piano I"
    And no formalization evidence is attached yet
    When her representative signs the commitment act at the branch
    And administration uploads the scanned act
    Then the enrolment shows the formalization as registered with its evidence attached
    And before the upload it showed as pending

  Scenario: A section with no configured capacity enrols without any limit
    Given the section of "Piano I" hosted by "Academia Musical" configures no capacity
    When the org admin enrols 30 students in "Piano I"
    Then every enrolment is accepted in that section
    And no capacity limit refuses any of them

  Scenario: A full configured section proposes a new one instead of blocking the enrolment
    Given the section of "Piano I" hosted by "Academia Musical" configures a capacity of 2
    And Lucia and Tomas already fill that section
    When the org admin enrols Sofia in "Piano I"
    Then Sofia's enrolment is not refused because the section is full
    And the system proposes opening a new section for her
    And her enrolment completes in the new section once it exists

  ──────────────────────────────────────────────
  TRANSFERS, PAUSES, WITHDRAWALS, RE-ENTRY (S14)
  ──────────────────────────────────────────────

  Scenario: Changing teacher is a transfer, and the origin stays in the history
    Given Lucia is enrolled in "Piano I" with instructor "Pedro" in the morning group
    When administration transfers her to instructor "Ana" for schedule reasons
    Then the "Piano I" morning enrolment is closed with reason "schedule"
    And a new enrolment under "Ana" is created
    And her history still shows the closed morning enrolment

  Scenario: Changing specialty closes one chair and opens another without erasing either
    Given Lucia is enrolled in "Piano I"
    When administration moves her from "Piano I" to "Canto I"
    Then the "Piano I" enrolment is closed with reason "specialty change"
    And she is enrolled in "Canto I"
    And her Piano history remains consultable

  Scenario: A temporary pause differs from a definitive withdrawal
    Given Sofia is enrolled in "Guitarra I"
    When administration marks her enrolment as paused for this period
    Then her enrolment reads "paused" and she keeps her place in the recorrido
    And when a definitive withdrawal is recorded instead it reads "withdrawn" with its reason

  Scenario: Re-entry after withdrawal keeps the earlier history
    Given Sofia withdrew from "Guitarra I" two periods ago with her history preserved
    When she re-enrols in "Guitarra I"
    Then a new enrolment is created for Sofia
    And her earlier withdrawn enrolment and its grades remain in her history