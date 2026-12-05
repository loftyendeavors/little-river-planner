# Hydrawise collector activation

Part A is intentionally inactive: the collector is not deployed, has no Hydrawise login, and makes no request to Hunter. The planner continues to accept typed watering runs and says **No controller read** until the collector has completed a read.

## The decision at activation

Hunter publishes no supported interface for the completed, zone-level run history this collector needs. The login-based interface appears to provide that history, but Hunter has not approved this planner's use of it and may refuse, change, or limit it. Even Hunter's Read-Only account role can start a zone in the Hydrawise app. The collector code is query-only and its tests reject a provider mutation, but a credential stored by the Worker is still capable of more than this code uses.

The provider also requires the Hydrawise app's own client ID and client secret, separate from the farm user's login. They identify the app to Hunter and are another part of this unpublished access route. Part B must establish where those credentials may be obtained and whether this use is permitted.

The first read asks for at most the preceding 30 days. That is a safety limit, not a promise that Hunter will return 30 days or a whole season.

## What Part B must add

Part B adds the Worker deployment configuration (the dedicated bucket binding, daily timer and Worker modules) and a planner screen for entering the reader address and read key. The owner will be able to connect from the planner without using a browser console. This page records the activation decision and the expected owner steps. Part B will supply the tested deployment and connection instructions.

## The two owner steps

1. If the Hydrawise plan permits another user, create a separate user for the collector with the least privilege Hunter offers. Do not reuse the primary farm login if a separate user is available.
2. After the reviewed Worker has been deployed, enter that user's login only as Cloudflare Worker secrets. Do not put it in the planner, this repository, a GitHub comment, or a message to an agent.

Activation should stop if Hunter declines access, the account cannot isolate the credential adequately, or the owner does not accept that Hunter may change or block the unpublished interface. Nothing in Part A needs activation to merge.

## Draft request to Hunter

> We operate a Hydrawise controller for an agricultural irrigation system and want to read completed run history into our private farm records once per day. We need controller and zone identifiers, actual start time, actual duration, and reported water use where available. The integration will be read-only, will not start or change irrigation, and will store credentials as secrets in our own Cloudflare Worker. Is there a Hunter-supported interface and account role for this use? Please also provide the permitted history window, request limit, authentication method, and any commercial-use terms.
