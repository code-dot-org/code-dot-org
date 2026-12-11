@no_mobile
@playwright
Feature: Policy Compliance
  Scenario: New under 13 account should be able to elect to sign out at the lockout.
    Given I am on "http://studio.code.org"
    Given CPA all user lockout phase

    When I create a young student in Colorado who has never signed in named "Sally Student" after CAP start and go home
    Then I am on "http://studio.code.org/lockout"

    # It should not be a pending request
    Then I wait to see "#lockout-panel-form"
    And element "#permission-status" contains text "Not Submitted"

  Scenario: Existing under 13 account in Colorado should not be locked out.
    Given I am on "http://studio.code.org"
    Given CPA all user lockout phase

    When I create a young student in Colorado who has never signed in named "Sally Student" before CAP start and go home
    Then I am on "http://studio.code.org/home"

  Scenario: Teacher should be able to connect a third-party account even without a state specified
    Given I am on "http://studio.code.org"
    Given CPA all user lockout phase
    Given I create a teacher who has never signed in named "Amstrad Teacher" after CAP start and go home

    # Find the unlocked buttons to connect an account
    Given I am on "http://studio.code.org/users/edit"
    Then I wait to see "#manage-linked-accounts"
    Then I wait until "form[action=\'/users/auth/google_oauth2?action=connect\'] button" is not disabled

  Scenario: Student should not be able to connect a third-party account until their account is unlocked
    Given I am on "http://studio.code.org"
    Given CPA all user lockout phase
    Given I create a young student in Colorado who has never signed in named "Coco Student" before CAP start and go home

    # Find the locked buttons to connect an account
    Given I am on "http://studio.code.org/users/edit"
    Then I wait to see "#manage-linked-accounts"
    Then I wait until "form[action=\'/users/auth/google_oauth2?action=connect\'] button" is disabled

    # Navigate the lockout process via the Account Settings page
    Then I wait to see "#lockout-linked-accounts-form"
    And element "#permission-status" contains text "Not Submitted"
    And I press keys "parent@example.com" for element "#parent-email"
    Then element "#lockout-submit" is enabled

    # Submit request
    Then I press "lockout-submit"
    Then I wait until element "#permission-status" contains text "Pending"

    # Accept request
    Then My parent permits my parental request

    # Find the now unlocked buttons to connect an account
    Given I am on "http://studio.code.org/users/edit"
    Then I wait to see "#manage-linked-accounts"
    Then I wait until "form[action=\'/users/auth/google_oauth2?action=connect\'] button" is not disabled

  Scenario: Sponsored student can add a personal login without a state
    Given I am on "http://studio.code.org"
    Given CPA all user lockout phase
    Given I create an authorized teacher-associated under-13 sponsored student named "Tandy" after CAP start

    Given I am on "http://studio.code.org/users/edit"
    Then I wait to see "#edit_user_create_personal_account"
    And element "#edit_user_create_personal_account input[type=\'password\']" is enabled
    And element "#lockout-linked-accounts-form" does not exist

  Scenario: Sponsored student in a policy state can add a personal login without parent permission
    Given I am on "http://studio.code.org"
    Given CPA all user lockout phase
    Given I create an authorized teacher-associated under-13 sponsored student in Colorado named "Tandy" after CAP start

    Given I am on "http://studio.code.org/users/edit"
    Then I wait to see "#edit_user_create_personal_account"
    And element "#edit_user_create_personal_account input[type=\'password\']" is enabled
    And element "#lockout-linked-accounts-form" does not exist
