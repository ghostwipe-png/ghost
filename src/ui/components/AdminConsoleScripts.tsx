export function AdminConsoleScripts() {
  return (
    <script
      dangerouslySetInnerHTML={{
        __html: `
          (function () {
            function getCsrf() {
              var names = ['__Host-ghost_csrf', 'ghost_csrf'];
              var parts = document.cookie.split(';');
              for (var i = 0; i < parts.length; i++) {
                var eq = parts[i].indexOf('=');
                if (eq === -1) continue;
                var k = parts[i].slice(0, eq).trim();
                if (names.indexOf(k) !== -1) {
                  try {
                    return decodeURIComponent(parts[i].slice(eq + 1).trim());
                  } catch (e) {
                    return parts[i].slice(eq + 1).trim();
                  }
                }
              }
              return '';
            }

            function getStepUpToken() {
              try {
                return sessionStorage.getItem('ghost_admin_stepup') || '';
              } catch (e) {
                return '';
              }
            }

            function promptStepUpIfNeeded() {
              var existing = getStepUpToken();
              if (existing) return existing;
              var entered = window.prompt('Enter step-up admin verification token:');
              if (entered && entered.trim()) {
                try {
                  sessionStorage.setItem('ghost_admin_stepup', entered.trim());
                } catch (e) {}
                return entered.trim();
              }
              return '';
            }

            async function postAdmin(url, payload, requireStepUp) {
              var headers = {
                'Content-Type': 'application/json',
                'X-Requested-With': 'XMLHttpRequest',
                'x-csrf-token': getCsrf()
              };
              if (requireStepUp) {
                var stepUp = promptStepUpIfNeeded();
                if (stepUp) headers['x-admin-stepup'] = stepUp;
              }

              var res = await fetch(url, {
                method: 'POST',
                cache: 'no-store',
                credentials: 'same-origin',
                headers: headers,
                body: JSON.stringify(payload || {})
              });

              var data = {};
              try {
                data = await res.json();
              } catch (e) {}

              if (res.status === 428 && data && data.code === 'STEPUP_REQUIRED') {
                try {
                  sessionStorage.removeItem('ghost_admin_stepup');
                } catch (e) {}
                var retryToken = window.prompt('Step-up token invalid or missing. Re-enter token:');
                if (retryToken && retryToken.trim()) {
                  try {
                    sessionStorage.setItem('ghost_admin_stepup', retryToken.trim());
                  } catch (e) {}
                  headers['x-admin-stepup'] = retryToken.trim();
                  res = await fetch(url, {
                    method: 'POST',
                    cache: 'no-store',
                    credentials: 'same-origin',
                    headers: headers,
                    body: JSON.stringify(payload || {})
                  });
                  try {
                    data = await res.json();
                  } catch (e) {}
                }
              }

              if (!res.ok) {
                throw new Error((data && data.error) || 'Admin request failed (' + res.status + ')');
              }
              return data;
            }

            var userForm = document.getElementById('admin-user-control-form');
            if (userForm) {
              userForm.addEventListener('submit', async function (e) {
                e.preventDefault();
                var out = document.getElementById('admin-user-result');
                var fd = new FormData(userForm);
                try {
                  var res = await postAdmin(
                    '/api/v1/admin/users/policy',
                    {
                      target_username: fd.get('target_username'),
                      role: fd.get('role'),
                      status: fd.get('status'),
                      reason: fd.get('reason'),
                      revoke_sessions: true
                    },
                    true
                  );
                  if (out) {
                    out.textContent =
                      'Updated @' + res.user.username + ' -> role: ' + res.user.role + ', status: ' + res.user.status;
                  }
                } catch (err) {
                  if (out) out.textContent = err && err.message ? err.message : 'Error updating user';
                }
              });
            }

            var controlForm = document.getElementById('admin-killswitch-form');
            if (controlForm) {
              controlForm.addEventListener('submit', async function (e) {
                e.preventDefault();
                var out = document.getElementById('admin-control-result');
                var fd = new FormData(controlForm);
                try {
                  var res = await postAdmin(
                    '/api/v1/admin/controls',
                    {
                      key: fd.get('control_key'),
                      enabled: fd.get('enabled') === 'true',
                      reason: fd.get('reason')
                    },
                    true
                  );
                  if (out) {
                    out.textContent =
                      'Control ' + res.control.key + ' set to ' + (res.control.enabled ? 'ENABLED' : 'DISABLED');
                  }
                } catch (err) {
                  if (out) out.textContent = err && err.message ? err.message : 'Error updating control';
                }
              });
            }

            var projectForm = document.getElementById('admin-project-control-form');
            if (projectForm) {
              projectForm.addEventListener('submit', async function (e) {
                e.preventDefault();
                var out = document.getElementById('admin-project-result');
                var fd = new FormData(projectForm);
                var action = String(fd.get('action') || '');
                var slug = String(fd.get('slug') || '');
                var reason = String(fd.get('reason') || '');
                var targetVersion = String(fd.get('target_version') || '').trim();

                try {
                  if (action === 'rollback') {
                    if (!targetVersion) {
                      if (out) out.textContent = 'Target version is required for release rollback.';
                      return;
                    }
                    var rb = await postAdmin(
                      '/api/v1/admin/releases/rollback',
                      { slug: slug, target_version: targetVersion, reason: reason },
                      true
                    );
                    if (out) {
                      out.textContent = 'Rolled back ' + rb.release.slug + ' to v' + rb.release.version;
                    }
                  } else {
                    var pr = await postAdmin(
                      '/api/v1/admin/projects/action',
                      { slug: slug, action: action, reason: reason },
                      true
                    );
                    if (out) {
                      out.textContent =
                        'Project ' + pr.project.slug + ' -> status: ' + pr.project.status + ', featured: ' + pr.project.featured;
                    }
                  }
                } catch (err) {
                  if (out) out.textContent = err && err.message ? err.message : 'Error executing project action';
                }
              });
            }

            var replayForm = document.getElementById('admin-webhook-replay-form');
            if (replayForm) {
              replayForm.addEventListener('submit', async function (e) {
                e.preventDefault();
                var out = document.getElementById('admin-ops-result');
                var fd = new FormData(replayForm);
                var endpointId = String(fd.get('endpoint_id') || '').trim();
                var limit = Number(fd.get('limit') || 25);
                var reason = String(fd.get('reason') || '');
                try {
                  var res = await postAdmin(
                    '/api/v1/admin/webhooks/replay',
                    {
                      endpoint_id: endpointId || undefined,
                      limit: limit,
                      reason: reason
                    },
                    true
                  );
                  if (out) {
                    out.textContent = 'Re-queued ' + res.queuedCount + ' failed webhook delivery(s).';
                  }
                } catch (err) {
                  if (out) out.textContent = err && err.message ? err.message : 'Webhook replay failed';
                }
              });
            }

            var quotaForm = document.getElementById('admin-quota-reset-form');
            if (quotaForm) {
              quotaForm.addEventListener('submit', async function (e) {
                e.preventDefault();
                var out = document.getElementById('admin-ops-result');
                var fd = new FormData(quotaForm);
                try {
                  var res = await postAdmin(
                    '/api/v1/admin/quotas/reset',
                    {
                      scope_key: fd.get('scope_key'),
                      reason: fd.get('reason')
                    },
                    true
                  );
                  if (out) {
                    out.textContent = 'Reset rate quota window for ' + res.scopeKey + '.';
                  }
                } catch (err) {
                  if (out) out.textContent = err && err.message ? err.message : 'Quota reset failed';
                }
              });
            }

            var purgeBtn = document.getElementById('admin-purge-cache-btn');
            if (purgeBtn) {
              purgeBtn.addEventListener('click', async function () {
                var reason = window.prompt('Reason for edge cache purge:', 'Manual admin cache purge');
                if (!reason || reason.trim().length < 3) return;
                try {
                  var res = await postAdmin(
                    '/api/v1/admin/cache/purge',
                    { namespace: 'all', reason: reason.trim() },
                    true
                  );
                  window.alert('Cache purged (' + res.purgedKeys + ' keys removed).');
                } catch (err) {
                  window.alert(err && err.message ? err.message : 'Cache purge failed');
                }
              });
            }
          })();
        `
      }}
    />
  );
}
