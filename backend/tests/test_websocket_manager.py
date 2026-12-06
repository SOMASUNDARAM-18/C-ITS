import time
import unittest

from app.websocket_manager import ConnectionManager


class FakeWebSocket:
    async def accept(self):
        pass

    async def send_json(self, message):
        pass


class ConnectionManagerTests(unittest.IsolatedAsyncioTestCase):
    async def test_heartbeat_keeps_connection_from_being_pruned_without_gps_updates(self):
        manager = ConnectionManager()
        await manager.connect("CAR123", FakeWebSocket())
        manager.vehicles["CAR123"].last_seen = time.time() - 11

        await manager.heartbeat("CAR123")
        await manager.prune_inactive(timeout_seconds=10)

        stats = await manager.stats()
        self.assertEqual(stats["connectedVehicles"], 1)

    async def test_nearby_vehicles_are_shared_within_communication_radius(self):
        manager = ConnectionManager()
        await manager.connect("CAR123", FakeWebSocket())
        await manager.connect("CAR456", FakeWebSocket())
        await manager.update_state(
            "CAR123", {"latitude": 40.0, "longitude": -73.0, "vehicleType": "Car"}
        )
        await manager.update_state(
            "CAR456", {"latitude": 40.0001, "longitude": -73.0, "vehicleType": "Car"}
        )

        nearby = await manager.nearby_of("CAR123")

        self.assertEqual([vehicle["vehicleId"] for vehicle in nearby], ["CAR456"])


if __name__ == "__main__":
    unittest.main()
