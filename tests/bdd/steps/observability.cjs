const assert = require('node:assert/strict');
const { execFile } = require('node:child_process');
const { randomUUID } = require('node:crypto');
const path = require('node:path');
const { setTimeout: delay } = require('node:timers/promises');
const { promisify } = require('node:util');
const { After, Given, Then, When, setDefaultTimeout } = require('@cucumber/cucumber');

const exec = promisify(execFile);
const api = process.env.SPOTLY_API_URL || 'http://localhost:8081';
const engine = process.env.SPOTLY_ENGINE_URL || 'http://localhost:8080';
const compose = ['compose', '-f', path.resolve(__dirname, '../../../api/docker-compose.yml')];
const searchPath = '/api/v1/engine/spots/search';
setDefaultTimeout(75000);

async function call(base, route, { method = 'GET', body, token } = {}) {
    const headers = {};
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (token) headers.Authorization = `Bearer ${token}`;
    const response = await fetch(base + route, {
        method, headers, body: JSON.stringify(body), signal: AbortSignal.timeout(6000),
    });
    const text = await response.text();
    return {
        status: response.status,
        body: response.headers.get('content-type')?.includes('json') && text ? JSON.parse(text) : text,
    };
}

async function registerHost() {
    const response = await call(api, '/api/v1/auth/register', {
        method: 'POST',
        body: { email: `bdd-${randomUUID()}@example.test`, password: randomUUID(), nickname: 'Observability QA' },
    });
    assert.equal(response.status, 201);
    assert.ok(response.body.access_token, 'Registration did not issue a session');
    return response.body.access_token;
}

async function waitForSpot(id) {
    const deadline = Date.now() + 45000;
    while (Date.now() < deadline) {
        const response = await call(engine, searchPath).catch(() => null);
        if (response?.status === 200 && response.body.spots.some(spot => spot.spot_id === id)) return;
        await delay(500);
    }
    assert.fail('The persisted spot did not appear in Crow within 45 seconds');
}

Given('I read the Crow health counters', async function () {
    const response = await call(engine, '/health');
    assert.equal(response.status, 200);
    this.health = response.body;
});

When('I send a search with invalid coordinates and a sync with an invalid body', async function () {
    this.invalidResponses = await Promise.all([
        call(engine, searchPath + '?latitude=91&longitude=19&radius_km=2'),
        call(engine, '/api/v1/engine/spots/sync', { method: 'POST', body: {} }),
    ]);
});

Then('both requests return 400', function () {
    assert.deepEqual(this.invalidResponses.map(response => response.status), [400, 400]);
});

Then('the search and sync errors are exposed in health and metrics', async function () {
    const health = await call(engine, '/health');
    assert.equal(health.status, 200);
    assert.ok(Number.isInteger(health.body.rtree_node_count));
    assert.ok(health.body.requests_total >= this.health.requests_total + 2);
    assert.ok(health.body.errors_total >= this.health.errors_total + 2);
    const metrics = await call(engine, '/metrics');
    assert.equal(metrics.status, 200);
    for (const route of ['search', 'sync']) {
        assert.match(metrics.body, new RegExp(
            `spotly_engine_http_errors_total\\{route="${route}",status_class="4xx"\\} [1-9]\\d*`
        ));
    }
});

Then('Crow logs both validation errors', async function () {
    const { stdout } = await exec('docker', [...compose, 'logs', '--since', '1m', 'search-engine']);
    assert.match(stdout, /event=validation_error route=search status=400/);
    assert.match(stdout, /event=validation_error route=sync status=400/);
});

When('I request my Spotlly profile without a session', async function () {
    this.response = await call(api, '/api/v1/auth/me');
});

Given('a host creates an active spot through Spring Boot', async function () {
    this.ownerToken = await registerHost();
    const response = await call(api, '/api/v1/spots', {
        token: this.ownerToken,
        method: 'POST',
        body: {
            title: 'Observability QA', latitude: 50.06465, longitude: 19.94498,
            address_street: 'Pawia 5', address_city: 'Kraków', spot_type: 'GARAGE',
            max_vehicle_size: 'SUV', access_type: 'OPEN', hourly_rate: 12.5,
        },
    });
    assert.equal(response.status, 201);
    this.spotId = response.body.id;
    assert.ok(this.spotId);
});

When('a different registered host tries to deactivate it', async function () {
    this.response = await call(api, `/api/v1/spots/${this.spotId}`, {
        method: 'DELETE', token: await registerHost(),
    });
});

Then('the API returns {int}', function (status) {
    assert.equal(this.response.status, status);
});

Given('Crow returns that spot in search', async function () {
    await waitForSpot(this.spotId);
});

When('I restart the search-engine container', async function () {
    await exec('docker', [...compose, 'restart', 'search-engine'], { timeout: 45000 });
});

Then('the same spot reappears in Crow search without another write', async function () {
    await waitForSpot(this.spotId);
});

When('I sign in through Google with a real test ID token', async function () {
    const token = process.env.SPOTLY_GOOGLE_ID_TOKEN;
    assert.ok(token, 'Set SPOTLY_GOOGLE_ID_TOKEN to run the OAuth scenario');
    this.response = await call(api, '/api/v1/auth/oauth/google', {
        method: 'POST', body: { id_token: token },
    });
});

Then('the issued Spotlly session can read the profile', async function () {
    const token = this.response.body.access_token;
    assert.ok(token, 'Google sign-in did not issue a Spotlly session');
    const profile = await call(api, '/api/v1/auth/me', { token });
    assert.equal(profile.status, 200);
    assert.ok(profile.body.email);
});

After(async function () {
    if (this.spotId) {
        const response = await call(api, `/api/v1/spots/${this.spotId}`, {
            method: 'DELETE', token: this.ownerToken,
        });
        assert.equal(response.status, 204, 'Could not deactivate the BDD fixture');
    }
});
