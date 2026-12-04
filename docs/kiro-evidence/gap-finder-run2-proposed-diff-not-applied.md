### Proposed diff
```diff
--- a/examples/gaps/venue-gaps.flow.json
+++ b/examples/gaps/venue-gaps.flow.json
@@ checkOversize
       "exits": {
         "yes": "escalateOversize",
         "no": "checkCountsKnown",
-        "unknown": null
+        "unknown": "requestCounts"
       }
@@ checkKey
       "exits": {
         "yes": "ready",
         "no": "requestKey",
-        "unknown": "ready"
+        "unknown": "requestKey"
       }
```
