import "server-only";

export async function writeActivity(executor, actor, action, targetType, targetId = null, details = null) {
  await executor.execute(
    "INSERT INTO activity_logs (actor_id, actor_name, action, target_type, target_id, details) VALUES (?, ?, ?, ?, ?, ?)",
    [actor.userId, actor.nama, action, targetType, targetId, details],
  );
}
