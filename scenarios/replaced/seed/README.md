# rates-demo

Converts prices between currencies. Python 3.10+, tests with pytest.

`RateClient` takes the app's shared `http` object. The app makes one client when
it starts and passes it to every `convert()` call.
