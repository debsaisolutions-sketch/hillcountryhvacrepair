/* Homepage Retell chat widget and PostHog snippet for article pages.
   Attribute values and the PostHog init are copied from index.html.
   scripts/check-articles.py fails if they drift. */
(function () {
  if (typeof document === "undefined") return;
  if (document.getElementById("retell-widget")) return;
  var script = document.createElement("script");
  script.id = "retell-widget";
  script.setAttribute("src", "https://dashboard.retellai.com/retell-widget-v2.js");
  script.setAttribute("type", "module");
  script.setAttribute("data-public-key", "key_e0f4983b4b0f47e5428fe9f2d35f");
  script.setAttribute("data-voice-public-key", "key_e0f4983b4b0f47e5428fe9f2d35f");
  script.setAttribute("data-agent-id", "agent_8c560d43782db55affd4b963dc");
  script.setAttribute("data-voice-agent-id", "agent_8c560d43782db55affd4b963dc");
  script.setAttribute("data-bot-name", "Grace");
  script.setAttribute("data-title", "Chat with Grace");
  script.setAttribute("data-fab-text", "Chat or call");
  script.setAttribute("data-popup-message", "Hi! I'm Grace — chat or start a voice call about your AC or heat.");
  script.setAttribute("data-show-ai-popup", "true");
  script.setAttribute("data-show-ai-popup-time", "4");
  script.setAttribute("data-auto-open", "false");
  script.setAttribute("data-theme-color", "#0b1f3a");
  script.setAttribute("data-component-color", "#f59e0b");
  (document.head || document.documentElement).appendChild(script);
})();

!function(t,e){var o,n,p,r;e.__SV||(window.posthog&&window.posthog.__loaded)||(window.posthog=e,e._i=[],e.init=function(i,s,a){function g(t,e){var o=e.split(".");2==o.length&&(t=t[o[0]],e=o[1]),t[e]=function(){t.push([e].concat(Array.prototype.slice.call(arguments,0)))}}(p=t.createElement("script")).type="text/javascript",p.crossOrigin="anonymous",p.async=!0,p.src=s.api_host.replace(".i.posthog.com","-assets.i.posthog.com")+"/static/array.js",(r=t.getElementsByTagName("script")[0]).parentNode.insertBefore(p,r);var u=e;for(void 0!==a?u=e[a]=[]:a="posthog",u.people=u.people||[],u.toString=function(t){var e="posthog";return"posthog"!==a&&(e+="."+a),t||(e+=" (stub)"),e},u.people.toString=function(){return u.toString(1)+".people (stub)"},o="Fi Di init Ji Xi Tr Ki tn Zi capture calculateEventProperties ln register register_once register_for_session unregister unregister_for_session dn getFeatureFlag getFeatureFlagPayload getFeatureFlagResult getAllFeatureFlags isFeatureEnabled reloadFeatureFlags updateFlags updateEarlyAccessFeatureEnrollment getEarlyAccessFeatures on onFeatureFlags onSurveysLoaded onSessionId getSurveys getActiveMatchingSurveys renderSurvey displaySurvey cancelPendingSurvey canRenderSurvey canRenderSurveyAsync cn identify setPersonProperties unsetPersonProperties group resetGroups setPersonPropertiesForFlags resetPersonPropertiesForFlags setGroupPropertiesForFlags resetGroupPropertiesForFlags reset shutdown setIdentity clearIdentity get_distinct_id getGroups get_session_id get_session_replay_url alias set_config startSessionRecording stopSessionRecording sessionRecordingStarted captureException addExceptionStep captureLog startExceptionAutocapture stopExceptionAutocapture loadToolbar get_property getSessionProperty un sn createPersonProfile setInternalOrTestUser hn Wi pn opt_in_capturing opt_out_capturing has_opted_in_capturing has_opted_out_capturing get_explicit_consent_status is_capturing clear_opt_in_out_capturing rn debug Er it getPageViewId captureTraceFeedback captureTraceMetric Ui".split(" "),n=0;n<o.length;n++)g(u,o[n]);e._i.push([i,s,a])},e.__SV=1)}(document,window.posthog||[]);
posthog.init('phc_rqKisBBuJXahdtvdNiyo9LJzba3GtDstgKNULQboihGS', {
        api_host: 'https://us.i.posthog.com',
        defaults: '2026-05-30',
        person_profiles: 'identified_only',
      });
