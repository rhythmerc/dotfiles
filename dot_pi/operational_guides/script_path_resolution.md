# 🛠️ Operational Guide: Local Script Execution Path Resolution (LSE-PR)

**Purpose:** This protocol addresses a known vulnerability in the execution environment where skills often incorrectly resolve local script paths relative to the Current Working Directory (CWD), leading to `MODULE_NOT_FOUND` errors.

**Mandatory Rule for all Agents/Assistants:**
When executing a script (`node ...`) provided by a skill located outside of the main repository structure, the agent **MUST** override default path resolution behavior. The relative paths used in the skill definition must be resolved against the **absolute root directory of the skill itself**, not the CWD.

---

## ⚙️ LSE-PR Protocol Steps

**Trigger:** Any time a local script execution from an external skills package is required (e.g., `/Users/rmercado/Documents/pi-extensions/...`).

**Step 1: Identify Skill Context and Base Directory.**
Determine the absolute path of the skill's containing directory (`SkillBaseDir`). This is the reliable root for all script references within that skill.

**Step 2: Analyze Relative Paths.**
Examine the intended command (e.g., `scripts/fetch_jira.js`). The path segment after the executable name is treated as relative to the `SkillBaseDir`.

**Step 3: Construct Absolute Command Path (The Fix).**
The executed script path must be constructed by joining the `SkillBaseDir` and the relative script path using system separators, resulting in the final, absolute path.

$$
\text{Absolute\_Script\_Path} = \texttt{SkillBaseDir} + \texttt{/} + \text{Relative\_Script\_Path}
$$

**Step 4: Execute the Corrected Command.**
The `bash` tool must be invoked using this constructed $\text{Absolute\_Script\_Path}$, ensuring the execution environment correctly locates the module.

---

### Example (Jira Fetcher Skill)

*   **SkillBaseDir:** `/Users/rmercado/Documents/pi-extensions/fetch_jira/skills/jira-fetcher`
*   **Relative Script Path:** `scripts/fetch_jira.js`
*   **Incorrect Command (Failure):** `node scripts/fetch_jira.js <TKEY>` (Fails because CWD != SkillBaseDir)
*   **Correct Execution (Success):** `node /Users/rmercado/Documents/pi-extensions/fetch_jira/skills/jira-fetcher/scripts/fetch_jira.js <TKEY>`

***
This protocol must be applied proactively to prevent path resolution failures and maintain reliable skill usage across all future sessions.
