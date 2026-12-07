from fastapi import WebSocket
from typing import Dict, List
import json


class ConnectionManager:
    def __init__(self):
        # Store active WebSockets per role and user ID (supports multiple open tabs per user)
        self.active_connections: Dict[str, Dict[int, List[WebSocket]]] = {
            "admin": {},
            "doctor": {},
            "patient": {},
        }

    async def connect(self, websocket: WebSocket, role: str, user_id: int = None):
        await websocket.accept()
        if role in self.active_connections and user_id is not None:
            conns = self.active_connections[role].setdefault(user_id, [])
            conns.append(websocket)

    def disconnect(self, websocket: WebSocket, role: str, user_id: int = None):
        if role in self.active_connections and user_id is not None:
            conns = self.active_connections[role].get(user_id)
            if conns:
                if websocket in conns:
                    conns.remove(websocket)
                if not conns:
                    del self.active_connections[role][user_id]

    async def _broadcast_role(self, role: str, message: dict):
        text_data = json.dumps(message)
        role_map = self.active_connections.get(role, {})
        dead: List[tuple[int, WebSocket]] = []

        for uid, conns in list(role_map.items()):
            for ws in list(conns):
                try:
                    await ws.send_text(text_data)
                except Exception:
                    dead.append((uid, ws))

        for uid, ws in dead:
            self.disconnect(ws, role, uid)

    async def broadcast_to_admins(self, message: dict):
        await self._broadcast_role("admin", message)

    async def send_to_doctor(self, doctor_id: int, message: dict):
        text_data = json.dumps(message)
        for ws in list(self.active_connections["doctor"].get(doctor_id, [])):
            try:
                await ws.send_text(text_data)
            except Exception:
                self.disconnect(ws, "doctor", doctor_id)

    async def broadcast_to_doctors(self, message: dict):
        await self._broadcast_role("doctor", message)

    async def send_to_patient(self, patient_id: int, message: dict):
        text_data = json.dumps(message)
        for ws in list(self.active_connections["patient"].get(patient_id, [])):
            try:
                await ws.send_text(text_data)
            except Exception:
                self.disconnect(ws, "patient", patient_id)

    async def broadcast_to_patients(self, message: dict):
        await self._broadcast_role("patient", message)

    async def broadcast_all(self, message: dict):
        # Broadcast minimal invalidation signal (no PII) so every role refreshes instantly
        await self.broadcast_to_admins(message)
        await self.broadcast_to_doctors(message)
        await self.broadcast_to_patients(message)


manager = ConnectionManager()
