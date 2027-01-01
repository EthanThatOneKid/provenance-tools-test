# pickup-demo

Shows where a buyer can collect an order. Python 3.10+, tests with pytest.

`SlotClient` takes the app's shared `http` object. The app makes one client when
it starts and passes it to every `free_slots()` call.
