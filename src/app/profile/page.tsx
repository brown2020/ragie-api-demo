import Profile from "@/components/Profile";
import RequireAuth from "@/components/RequireAuth";

export default function ProfilePage() {
  return (
    <RequireAuth>
      <Profile />
    </RequireAuth>
  );
}
