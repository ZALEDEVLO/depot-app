import hmac

from django.conf import settings
from rest_framework.permissions import BasePermission


class JetonAgentValide(BasePermission):
    message = "Jeton agent invalide."

    def has_permission(self, request, view):
        attendu = getattr(settings, "AGENT_API_TOKEN", "")
        recu = request.headers.get("X-Agent-Token", "")
        if len(attendu) < 32 or not recu:
            return False
        return hmac.compare_digest(attendu.encode(), recu.encode())