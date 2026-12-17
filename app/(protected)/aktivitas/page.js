import pool from "../../lib/db";
import { requirePermission } from "../../lib/auth";

const formatTime = (date) => new Date(date).toLocaleString("id-ID", {
  dateStyle: "medium",
  timeStyle: "short",
});

export default async function ActivityPage() {
  await requirePermission("activity:view");
  const [activities] = await pool.execute(
    "SELECT id, actor_name, action, target_type, target_id, details, created_at FROM activity_logs ORDER BY created_at DESC LIMIT 200",
  );

  return (
    <>
      <div className="page-heading">
        <div><p className="eyebrow">Audit operasional</p><h1>Log Aktivitas</h1><p className="subtitle">Aktivitas penting pengguna terbaru.</p></div>
      </div>
      <section className="card">
        {activities.length === 0 ? <div className="empty-state">Belum ada aktivitas tercatat.</div> : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>Waktu</th><th>Pengguna</th><th>Aksi</th><th>Objek</th><th>Detail</th></tr></thead>
              <tbody>{activities.map((activity) => (
                <tr key={activity.id}>
                  <td>{formatTime(activity.created_at)}</td>
                  <td className="table-primary">{activity.actor_name}</td>
                  <td>{activity.action}</td>
                  <td>{activity.target_type}{activity.target_id ? ` #${activity.target_id}` : ""}</td>
                  <td>{activity.details || "—"}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
