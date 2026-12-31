const fs = require('fs');
const path = require('path');

const manifestsDir = path.join(__dirname, 'manifests');
const changelogsDir = path.join(__dirname, 'changelogs');
const outputFile = path.join(__dirname, 'stats.json');

function getManifestFiles() {
  return fs.readdirSync(manifestsDir).filter(f => f.endsWith('.json'));
}

function getChangelogFiles() {
  return fs.readdirSync(changelogsDir).filter(f => f.endsWith('.json'));
}

function readJSON(filePath) {
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch (e) {
    console.error(`Error reading ${filePath}:`, e.message);
    return null;
  }
}

function countVersions(changelog) {
  if (!changelog) return 0;
  return Object.keys(changelog).length;
}

function calculateAverageTimeBetweenUpdates(changelog) {
  if (!changelog) return null;
  
  const versions = Object.values(changelog)
    .filter(v => v.createdAt)
    .sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
  
  if (versions.length < 2) return null;
  
  let totalDays = 0;
  for (let i = 1; i < versions.length; i++) {
    const diff = new Date(versions[i].createdAt) - new Date(versions[i - 1].createdAt);
    totalDays += diff / (1000 * 60 * 60 * 24);
  }
  
  return totalDays / (versions.length - 1);
}

function extractConnectivity(drivers) {
  const connectivity = new Set();
  
  if (!drivers) return connectivity;
  
  drivers.forEach(driver => {
    if (driver.connectivity) {
      driver.connectivity.forEach(c => connectivity.add(c));
    }
  });
  
  return connectivity;
}

function extractCapabilities(drivers) {
  const capabilities = [];
  
  if (!drivers) return capabilities;
  
  drivers.forEach(driver => {
    if (driver.capabilities) {
      capabilities.push(...driver.capabilities);
    }
  });
  
  return capabilities;
}

function isIn2026(dateString) {
  if (!dateString) return false;
  const date = new Date(dateString);
  return date.getFullYear() === 2026;
}

function analyzeData() {
  console.log('Starting analysis...');
  
  const manifestFiles = getManifestFiles();
  const changelogFiles = getChangelogFiles();
  
  console.log(`Found ${manifestFiles.length} manifests and ${changelogFiles.length} changelogs`);
  
  const stats = {
    totalApps: manifestFiles.length,
    totalDrivers: 0,
    authorStats: {},
    updateFrequency: [],
    connectivityProtocols: {},
    driverCounts: [],
    categoryCounts: {},
    capabilityCounts: {},
    donation: { withDonation: 0, total: 0 },
    withDrivers: 0,
    cloudAvailable: 0,
    sourceAvailable: 0,
    forumTopicSet: 0,
    issuesUrlSet: 0,
    verifiedDevelopers: 0,
    totalDevelopers: 0,
    averageTimeBetweenUpdates: [],
    
    // 2026 recap stats
    year2026: {
      newApps: 0,
      newDevelopers: new Set(),
      allDevelopers: new Set(),
      protocolCounts: {},
      categoryCounts: {},
      totalVersionsPublished: 0
    }
  };
  
  // Analyze manifests
  manifestFiles.forEach(file => {
    const manifest = readJSON(path.join(manifestsDir, file));
    if (!manifest) return;
    
    const appId = file.replace('.json', '');
    const liveBuild = manifest.liveBuild;
    
    if (!liveBuild) return;
    
    // Check if app was created in 2026
    const changelogPath = path.join(changelogsDir, file);
    let isNewIn2026 = false;
    if (fs.existsSync(changelogPath)) {
      const changelog = readJSON(changelogPath);
      if (changelog) {
        const versions = Object.values(changelog).filter(v => v.createdAt);
        if (versions.length > 0) {
          const sortedVersions = versions.sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
          const firstVersion = sortedVersions[0];
          if (isIn2026(firstVersion.createdAt)) {
            isNewIn2026 = true;
            stats.year2026.newApps++;
          }
        }
        
        // Count total versions published in 2026
        versions.forEach(v => {
          if (isIn2026(v.createdAt)) {
            stats.year2026.totalVersionsPublished++;
          }
        });
      }
    }
    
    // Author statistics
    if (manifest.author && manifest.author.name) {
      const authorName = manifest.author.name;
      const authorId = manifest.author.userId;
      
      if (!stats.authorStats[authorName]) {
        stats.authorStats[authorName] = { 
          count: 0, 
          verified: manifest.author.verified || false,
          userId: authorId 
        };
      }
      stats.authorStats[authorName].count++;
      
      // Track all developers
      stats.year2026.allDevelopers.add(authorId);
      
      // Track new developers in 2026
      if (isNewIn2026) {
        stats.year2026.newDevelopers.add(authorId);
      }
    }
    
    // Verified developers
    if (manifest.author) {
      stats.totalDevelopers++;
      if (manifest.author.verified) {
        stats.verifiedDevelopers++;
      }
    }
    
    // Connectivity protocols
    if (liveBuild.drivers) {
      const connectivity = extractConnectivity(liveBuild.drivers);
      connectivity.forEach(protocol => {
        stats.connectivityProtocols[protocol] = (stats.connectivityProtocols[protocol] || 0) + 1;
        
        // Track protocols for new apps in 2026
        if (isNewIn2026) {
          stats.year2026.protocolCounts[protocol] = (stats.year2026.protocolCounts[protocol] || 0) + 1;
        }
      });
      
      // Driver count
      const driverCount = liveBuild.drivers.length;
      stats.driverCounts.push(driverCount);
      stats.totalDrivers += driverCount;
      
      if (driverCount > 0) {
        stats.withDrivers++;
      }
      
      // Capabilities
      const capabilities = extractCapabilities(liveBuild.drivers);
      capabilities.forEach(cap => {
        stats.capabilityCounts[cap] = (stats.capabilityCounts[cap] || 0) + 1;
      });
    }
    
    // Category
    if (liveBuild.category) {
      stats.categoryCounts[liveBuild.category] = (stats.categoryCounts[liveBuild.category] || 0) + 1;
      
      // Track categories for new apps in 2026
      if (isNewIn2026) {
        stats.year2026.categoryCounts[liveBuild.category] = (stats.year2026.categoryCounts[liveBuild.category] || 0) + 1;
      }
    }
    
    // Donation
    stats.donation.total++;
    if (liveBuild.contributing && liveBuild.contributing.donate) {
      stats.donation.withDonation++;
    }
    
    // Cloud availability
    if (liveBuild.platforms && liveBuild.platforms.includes('cloud')) {
      stats.cloudAvailable++;
    }
    
    // Source code
    if (liveBuild.source) {
      stats.sourceAvailable++;
    }
    
    // Forum topic
    if (liveBuild.homeyCommunityTopicId) {
      stats.forumTopicSet++;
    }
    
    // Issues URL
    if (liveBuild.bugs) {
      stats.issuesUrlSet++;
    }
    
    // Update frequency
    if (fs.existsSync(changelogPath)) {
      const changelog = readJSON(changelogPath);
      const versionCount = countVersions(changelog);
      
      if (versionCount > 0) {
        stats.updateFrequency.push({
          appId: appId,
          name: liveBuild.name?.en || appId,
          versions: versionCount
        });
        
        const avgTime = calculateAverageTimeBetweenUpdates(changelog);
        if (avgTime !== null) {
          stats.averageTimeBetweenUpdates.push(avgTime);
        }
      }
    }
  });
  
  // Get unique developer count
  const uniqueDevelopers = new Set(Object.values(stats.authorStats).map(a => a.userId).filter(id => id));
  
  // Find most popular protocol and category in 2026
  const mostPopularProtocol2026 = Object.entries(stats.year2026.protocolCounts)
    .sort((a, b) => b[1] - a[1])[0];
  
  const mostPopularCategory2026 = Object.entries(stats.year2026.categoryCounts)
    .sort((a, b) => b[1] - a[1])[0];
  
  // Calculate derived statistics
  const avgDrivers = stats.driverCounts.length > 0
    ? stats.driverCounts.reduce((a, b) => a + b, 0) / stats.driverCounts.length
    : 0;
  
  const results = {
    totalApps: stats.totalApps,
    totalDrivers: stats.totalDrivers,
    totalDevelopers: uniqueDevelopers.size,
    mostFrequentlyUpdatedApp: stats.updateFrequency.sort((a, b) => b.versions - a.versions)[0],
    topAuthors: Object.entries(stats.authorStats)
      .sort((a, b) => b[1].count - a[1].count)
      .slice(0, 10)
      .map(([name, data]) => ({ name, count: data.count, verified: data.verified })),
    authorWithMostApps: Object.entries(stats.authorStats)
      .sort((a, b) => b[1].count - a[1].count)[0],
    averageTimeBetweenUpdatesDays: stats.averageTimeBetweenUpdates.length > 0
      ? stats.averageTimeBetweenUpdates.reduce((a, b) => a + b, 0) / stats.averageTimeBetweenUpdates.length
      : 0,
    connectivityProtocols: stats.connectivityProtocols,
    averageDriversPerApp: Math.round(avgDrivers),
    averageDriversPerAppExact: avgDrivers,
    donationPercentage: (stats.donation.withDonation / stats.donation.total) * 100,
    donationCount: { withDonation: stats.donation.withDonation, total: stats.donation.total },
    appsWithDriversPercentage: (stats.withDrivers / stats.totalApps) * 100,
    appsWithDriversCount: stats.withDrivers,
    cloudAvailablePercentage: (stats.cloudAvailable / stats.totalApps) * 100,
    cloudAvailableCount: stats.cloudAvailable,
    sourceAvailablePercentage: (stats.sourceAvailable / stats.totalApps) * 100,
    sourceAvailableCount: stats.sourceAvailable,
    forumTopicPercentage: (stats.forumTopicSet / stats.totalApps) * 100,
    forumTopicCount: stats.forumTopicSet,
    issuesUrlPercentage: (stats.issuesUrlSet / stats.totalApps) * 100,
    issuesUrlCount: stats.issuesUrlSet,
    verifiedDevelopersPercentage: uniqueDevelopers.size > 0 
      ? (stats.verifiedDevelopers / uniqueDevelopers.size) * 100 
      : 0,
    verifiedDevelopersCount: { verified: stats.verifiedDevelopers, total: uniqueDevelopers.size },
    topCapabilities: Object.entries(stats.capabilityCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([name, count]) => ({ name, count })),
    categories: stats.categoryCounts,
    
    // 2025 recap stats
    year2025Recap: {
      newApps: 205,
      newDevelopers: 148,
      totalVersionsPublished: 5424,
      mostPopularProtocol: { name: 'cloud', count: 51 },
      mostPopularCategory: { name: 'tools', count: 45 },
      protocolCounts: {
        cloud: 51,
        ble: 5,
        lan: 45,
        matter: 7,
        zigbee: 14,
        zwave: 3,
        infrared: 3,
        rf433: 1
      },
      categoryCounts: {
        tools: 45,
        localization: 2,
        energy: 40,
        security: 12,
        appliances: 25,
        internet: 21,
        lights: 18,
        climate: 34,
        video: 3,
        music: 5
      }
    },

    // 2026 Recap
    year2026Recap: {
      newApps: stats.year2026.newApps,
      newDevelopers: stats.year2026.newDevelopers.size,
      totalVersionsPublished: stats.year2026.totalVersionsPublished,
      mostPopularProtocol: mostPopularProtocol2026 ? {
        name: mostPopularProtocol2026[0],
        count: mostPopularProtocol2026[1]
      } : null,
      mostPopularCategory: mostPopularCategory2026 ? {
        name: mostPopularCategory2026[0],
        count: mostPopularCategory2026[1]
      } : null,
      protocolCounts: stats.year2026.protocolCounts,
      categoryCounts: stats.year2026.categoryCounts
    }
  };
  
  return results;
}

// Run analysis
const results = analyzeData();

// Write to file
fs.writeFileSync(outputFile, JSON.stringify(results, null, 2));

console.log('\n=== Analysis Complete ===');
console.log(`Results saved to: ${outputFile}`);
console.log(`\nKey findings:`);
console.log(`- Total apps: ${results.totalApps}`);
console.log(`- Total drivers: ${results.totalDrivers}`);
console.log(`- Total developers: ${results.totalDevelopers}`);
console.log(`- Most frequently updated: ${results.mostFrequentlyUpdatedApp?.name} (${results.mostFrequentlyUpdatedApp?.versions} versions)`);
console.log(`- Author with most apps: ${results.authorWithMostApps?.[0]} (${results.authorWithMostApps?.[1].count} apps)`);
console.log(`- Average time between updates: ${results.averageTimeBetweenUpdatesDays.toFixed(1)} days`);
console.log(`- Average drivers per app: ${results.averageDriversPerApp}`);
console.log(`- Apps with donation option: ${results.donationPercentage.toFixed(1)}%`);
console.log(`- Apps available on Cloud: ${results.cloudAvailablePercentage.toFixed(1)}%`);
console.log(`\n=== 2026 Year Recap ===`);
console.log(`- New apps in 2026: ${results.year2026Recap.newApps}`);
console.log(`- New developers in 2026: ${results.year2026Recap.newDevelopers}`);
console.log(`- Total versions published in 2026: ${results.year2026Recap.totalVersionsPublished}`);
console.log(`- Most popular protocol in new apps: ${results.year2026Recap.mostPopularProtocol?.name} (${results.year2026Recap.mostPopularProtocol?.count} apps)`);
console.log(`- Most popular category in new apps: ${results.year2026Recap.mostPopularCategory?.name} (${results.year2026Recap.mostPopularCategory?.count} apps)`);