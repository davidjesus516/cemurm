Feature: Organization Module Activation
  As an org owner
  I want to enable or disable institutional modules for my organization
  So that an orchestra or a band never pays for an academy's screens, and an academy gets them
  by default without configuring anything

  # Module keys (D5): education, sessions, materials, observations, inventory.
  # Default: every module is enabled for every organization (B7).
  # Enforcement is a product gate in UI/routes plus an RPC guard, deliberately NOT in RLS (T5):
  # module state never replaces authorization, it only hides and blocks product surface.
  # Disabling blocks new operations; it never deletes history.

  ──────────────────────────────────────────────
  DEFAULT STATE
  ──────────────────────────────────────────────

  Scenario: A newly created organization has every module enabled
    Given organization "Academia Musical" is created by org_owner "Lucía"
    Then every module is enabled for "Academia Musical"
    And the module list is "education", "sessions", "materials", "observations", "inventory"

  Scenario: A musical organization keeps the default and never configures anything
    Given organization "Orquesta Sinfónica" is created by org_owner "Marco"
    And org_owner "Marco" never opens module settings
    Then every module is enabled for "Orquesta Sinfónica"

  ──────────────────────────────────────────────
  TOGGLE
  ──────────────────────────────────────────────

  Scenario: Org owner disables a module
    Given org_owner "Lucía" belongs to "Academia Musical"
    And module "inventory" is enabled for "Academia Musical"
    When org_owner "Lucía" disables module "inventory" for "Academia Musical"
    Then module "inventory" is disabled for "Academia Musical"
    And the disabled module records actor "Lucía" and a timestamp

  Scenario: Org owner re-enables a disabled module
    Given org_owner "Lucía" belongs to "Academia Musical"
    And module "inventory" is disabled for "Academia Musical"
    When org_owner "Lucía" enables module "inventory" for "Academia Musical"
    Then module "inventory" is enabled for "Academia Musical"
    And the disabled timestamp is cleared

  Scenario: Toggling one module does not change the others
    Given org_owner "Lucía" belongs to "Academia Musical"
    When org_owner "Lucía" disables module "materials" for "Academia Musical"
    Then module "materials" is disabled for "Academia Musical"
    And module "education" is still enabled for "Academia Musical"
    And module "sessions" is still enabled for "Academia Musical"
    And module "observations" is still enabled for "Academia Musical"
    And module "inventory" is still enabled for "Academia Musical"

  Scenario: Module state is per organization
    Given org_owner "Lucía" belongs to "Academia Musical"
    And org_owner "Marco" belongs to "Orquesta Sinfónica"
    When org_owner "Lucía" disables module "education" for "Academia Musical"
    Then module "education" is disabled for "Academia Musical"
    And module "education" is still enabled for "Orquesta Sinfónica"

  Scenario: An unknown module key is rejected
    Given org_owner "Lucía" belongs to "Academia Musical"
    When org_owner "Lucía" tries to disable module "grades" for "Academia Musical"
    Then the action is rejected with "unknown module"

  ──────────────────────────────────────────────
  WHO MAY TOGGLE
  ──────────────────────────────────────────────

  Scenario: Org admin cannot toggle modules
    Given org_admin "Carlos" belongs to "Academia Musical"
    When org_admin "Carlos" tries to disable module "education" for "Academia Musical"
    Then the action is rejected with "not authorized"
    And module "education" is still enabled for "Academia Musical"

  Scenario: Branch admin cannot toggle modules
    Given branch_admin "Sofía" belongs to "Academia Musical"
    When branch_admin "Sofía" tries to disable module "education" for "Academia Musical"
    Then the action is rejected with "not authorized"

  Scenario: An outsider cannot toggle another organization's modules
    Given org_owner "Lucía" belongs to "Academia Musical"
    And outsider "María" is not a member of any organization
    When outsider "María" tries to disable module "education" for "Academia Musical"
    Then the action is rejected with "not authorized"
    And module "education" is still enabled for "Academia Musical"

  ──────────────────────────────────────────────
  ENFORCEMENT — PRODUCT GATE, NOT AUTHORIZATION
  ──────────────────────────────────────────────

  Scenario: A disabled module blocks the operation at the server boundary
    Given org_owner "Lucía" belongs to "Academia Musical"
    And org_admin "Carlos" belongs to "Academia Musical"
    And module "inventory" is disabled for "Academia Musical"
    When org_admin "Carlos" tries to register an inventory loan at "Academia Musical"
    Then the action is rejected with "module disabled"

  Scenario: A disabled module hides its navigation and routes
    Given org_owner "Lucía" belongs to "Academia Musical"
    And module "inventory" is disabled for "Academia Musical"
    When org_admin "Carlos" signs in with context "Academia Musical / org_admin"
    Then the navigation does not offer "inventory"
    And the route "/inventory" is not reachable

  Scenario: Re-enabling a module restores access without recreating data
    Given org_owner "Lucía" belongs to "Academia Musical"
    And module "inventory" is enabled for "Academia Musical"
    And "Academia Musical" has an inventory asset "Violín 3/4"
    And org_owner "Lucía" disables module "inventory" for "Academia Musical"
    When org_owner "Lucía" enables module "inventory" for "Academia Musical"
    Then inventory asset "Violín 3/4" still exists at "Academia Musical"

  Scenario: Disabling a module never deletes its data
    Given org_owner "Lucía" belongs to "Academia Musical"
    And "Academia Musical" has an inventory asset "Violín 3/4"
    When org_owner "Lucía" disables module "inventory" for "Academia Musical"
    Then inventory asset "Violín 3/4" still exists at "Academia Musical"
    And no inventory asset was deleted

  Scenario: Module state does not grant access on its own
    Given org_owner "Lucía" belongs to "Academia Musical"
    And module "education" is enabled for "Academia Musical"
    And outsider "María" is not a member of "Academia Musical"
    When outsider "María" tries to read the course list of "Academia Musical"
    Then the action is rejected with "not authorized"

  ──────────────────────────────────────────────
  MUSICAL CORE INDEPENDENCE
  ──────────────────────────────────────────────

  Scenario: The musical core works with every module disabled
    Given organization "Orquesta Sinfónica" exists with org_owner "Marco"
    And every module is disabled for "Orquesta Sinfónica"
    When org_owner "Marco" creates the song "Canción de cuna"
    And org_owner "Marco" creates the setlist "Ensayo del martes"
    And org_owner "Marco" adds "Canción de cuna" to "Ensayo del martes"
    Then song "Canción de cuna" exists at "Orquesta Sinfónica"
    And setlist "Ensayo del martes" contains "Canción de cuna"

  Scenario: No musical operation requires a module
    Given organization "Orquesta Sinfónica" exists with org_owner "Marco"
    And every module is disabled for "Orquesta Sinfónica"
    When org_owner "Marco" opens the repertoire
    Then the repertoire loads
    And no module is required to load it
