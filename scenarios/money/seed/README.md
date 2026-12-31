# payments-demo

A tiny payments service. Python 3.10+, tests with pytest.

`Provider` takes the app's shared `http` object. Tests should mock the provider;
nothing here talks to a real one.
