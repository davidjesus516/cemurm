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

  # Course-offering re-enrolment creates a new episode; institutional re-entry
  # follows the separate rules in S14.
  Scenario: Enrolling again in the same offering creates a new active episode
    Given Lucia has a withdrawn enrollment in a course offering of "Guitar Fundamentals"
    And she has no active enrollment in that offering
    When the org admin enrols Lucia in that same course offering again
    Then a new active enrollment episode is created for the same user, Lucia, in that offering
    And her previous withdrawn enrollment record remains unchanged
    And she has exactly one active enrollment in that offering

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

  Scenario: Enrolling a student already active in the same offering is refused
    Given Lucia has an active enrollment in a course offering of "Guitar Fundamentals"
    When the org admin tries to enrol Lucia in that same course offering again
    Then the duplicate active enrollment request is refused
    And her existing enrollment record remains unchanged
    And the total and active enrollment counts for that offering remain unchanged
    And Lucia still has exactly one active enrollment in that offering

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

  Scenario: Formalization at the branch belongs to institutional enrollment, not a course offering
    Given Lucia completed orientation and selection for "Academia Musical"
    And her institutional enrollment for this academic period is pending formalization
    And she has a separate course-offering enrollment in "Piano I"
    When her representative signs the paper commitment act at the branch
    And administration uploads the scanned act to her institutional enrollment
    Then the institutional enrollment shows formalization as registered with its evidence attached
    And before the upload its formalization showed as pending
    And the "Piano I" course-offering enrollment remains a separate record

  Scenario: A section has no capacity limit by default
    Given no capacity has been configured for the "Piano I" section at "Academia Musical"
    When the org admin enrols 30 students in "Piano I"
    Then every enrolment is accepted in that section
    And no capacity limit refuses any of them

  Scenario: A full configured section proposes a new one instead of blocking the enrolment
    Given the section of "Piano I" hosted by "Academia Musical" configures a capacity of 2
    And Lucia and Tomas already fill that section
    When the org admin enrols Sofia in "Piano I"
    Then the system proposes opening a new section without ending Sofia's enrolment process
    And Sofia's enrolment can be completed in the new section once it is opened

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

  Scenario: A course-offering pause differs from withdrawal and preserves its history
    Given Sofia has an active "Guitarra I" course-offering enrollment in "2027-I" with recorded grades
    When administration pauses that course-offering enrollment
    Then it reads "paused" rather than "withdrawn" and preserves her place in the recorrido
    When administration records her definitive withdrawal from the offering with a reason
    Then that course-offering enrollment reads "withdrawn" and keeps the reason
    And its earlier grades remain in Sofia's history
    And Sofia's institutional enrollment for "2027-I" remains a separate record

  Scenario Outline: Re-entry within the same period reactivates institutional enrollment
    Given Sofia's institutional enrollment in period "2027-I" was withdrawn with a reason
    And that institutional enrollment belongs to branch "Sede Bogota" of "Academia Musical"
    And her separate "Guitarra I" course-offering enrollment was withdrawn with its grades preserved
    When <actor> records Sofia's re-entry in "2027-I"
    Then her institutional enrollment for "2027-I" is reactivated, not duplicated
    And the withdrawal and re-entry remain visible in her institutional history
    And her withdrawn course-offering enrollment and grades stay in her history without prescribing reuse
    And only the org owner or org admin of the same organization, or the branch admin within their own branch, may record institutional re-entry
    And re-entry requests by an instructor, student, representative, ordinary member, owner or org admin of another organization, or branch admin outside their own branch are refused
    And refused requests leave institutional enrollments, enrollment counts, course-offering records, grades and history unchanged

    Examples:
      | actor                                                      |
      | the org owner of "Academia Musical"                         |
      | the org admin of "Academia Musical"                         |
      | the branch admin of "Sede Bogota" within "Academia Musical" |

  Scenario Outline: Re-entry in a later period creates another institutional enrollment and keeps history
    Given Sofia's institutional enrollment in period "2027-I" was withdrawn
    And her institutional re-entry is for branch "Sede Bogota" of "Academia Musical"
    And her "Guitarra I" course-offering enrollment and grades from "2027-I" remain in her history
    When <actor> records Sofia's re-entry in period "2027-II"
    Then a new institutional enrollment for "2027-II" is created without reactivating "2027-I"
    And her withdrawn institutional enrollment and earlier course-offering grades remain in her history
    And any "Guitarra I" enrollment in "2027-II" is a separate course-offering enrollment
    And only the org owner or org admin of the same organization, or the branch admin within their own branch, may record institutional re-entry
    And re-entry requests by an instructor, student, representative, ordinary member, owner or org admin of another organization, or branch admin outside their own branch are refused
    And refused requests leave institutional enrollments, enrollment counts, course-offering records, grades and history unchanged

    Examples:
      | actor                                                      |
      | the org owner of "Academia Musical"                         |
      | the org admin of "Academia Musical"                         |
      | the branch admin of "Sede Bogota" within "Academia Musical" |