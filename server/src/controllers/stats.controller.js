const Incident = require('../models/Incident');

/**
 * GET /api/stats — single aggregation with $facet.
 * Returns: count by status, count by severity, avg time-to-resolve (minutes, resolved only; null if none).
 */
async function getStats(req, res, next) {
  try {
    const stats = await Incident.aggregate([
      {
        $facet: {
          // Count by status (open, investigating, resolved)
          byStatus: [
            { $group: { _id: '$status', count: { $sum: 1 } } },
            { $project: { _id: 0, status: '$_id', count: 1 } },
          ],
          // Count by severity (P1, P2, P3, P4)
          bySeverity: [
            { $group: { _id: '$severity', count: { $sum: 1 } } },
            { $project: { _id: 0, severity: '$_id', count: 1 } },
          ],
          // Average time-to-resolve (minutes) for resolved incidents only
          avgTimeToResolve: [
            { $match: { status: 'resolved', resolvedAt: { $ne: null }, createdAt: { $ne: null } } },
            {
              $project: {
                durationMinutes: {
                  $divide: [
                    { $subtract: ['$resolvedAt', '$createdAt'] },
                    1000 * 60, // ms → minutes
                  ],
                },
              },
            },
            { $group: { _id: null, avgMinutes: { $avg: '$durationMinutes' } } },
            { $project: { _id: 0, avgMinutes: 1 } },
          ],
        },
      },
    ]);

    const facet = stats[0];

    // Transform byStatus array into an object { open: N, investigating: N, resolved: N }
    const byStatus = { open: 0, investigating: 0, resolved: 0 };
    facet.byStatus.forEach((item) => {
      if (byStatus.hasOwnProperty(item.status)) {
        byStatus[item.status] = item.count;
      }
    });

    // Transform bySeverity array into an object { P1: N, P2: N, P3: N, P4: N }
    const bySeverity = { P1: 0, P2: 0, P3: 0, P4: 0 };
    facet.bySeverity.forEach((item) => {
      if (bySeverity.hasOwnProperty(item.severity)) {
        bySeverity[item.severity] = item.count;
      }
    });

    // avgTimeToResolve: facet returns [{ avgMinutes: <number> }] or [] if no resolved incidents
    const avgMinutes = facet.avgTimeToResolve.length > 0
      ? Math.round(facet.avgTimeToResolve[0].avgMinutes * 100) / 100 // 2 decimal places
      : null;

    res.status(200).json({
      success: true,
      data: {
        byStatus,
        bySeverity,
        avgTimeToResolveMinutes: avgMinutes,
      },
    });
  } catch (err) {
    next(err);
  }
}

module.exports = { getStats };