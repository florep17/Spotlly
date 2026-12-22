Feature: Spotlly observability and recovery

  Scenario: Crow logs rejected requests and publishes error counters
    Given I read the Crow health counters
    When I send a search with invalid coordinates and a sync with an invalid body
    Then both requests return 400
    And the search and sync errors are exposed in health and metrics
    And Crow logs both validation errors

  Scenario: A request without an API session is rejected
    When I request my Spotlly profile without a session
    Then the API returns 401

  Scenario: A different host cannot deactivate a spot
    Given a host creates an active spot through Spring Boot
    When a different registered host tries to deactivate it
    Then the API returns 403

  Scenario: Spring Boot restores an active spot after Crow restarts
    Given a host creates an active spot through Spring Boot
    And Crow returns that spot in search
    When I restart the search-engine container
    Then the same spot reappears in Crow search without another write

  @oauth
  Scenario: A Google ID token starts a Spotlly session
    When I sign in through Google with a real test ID token
    Then the API returns 200
    And the issued Spotlly session can read the profile
