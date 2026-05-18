# Local Script Execution Path Resolution (LSE-PR)

**Goal:** Prevent path resolution errors when running skills scripts. Scripts must resolve paths relative to the skill's package root, not the CWD.

## Protocol Steps
1.  **Identify SkillBaseDir:** Determine the absolute root directory of the external skill package.
2.  **Construct Absolute Path:** Concatenate: `SkillBaseDir` + `/` + `RelativeScriptPath`.
3.  **Execute:** Use the full $\text{Absolute\_Script\_Path}$ in all `node` commands to guarantee correct module resolution.

**Mandate:** Always use the absolute skill path for execution to prevent MODULE_NOT_FOUND errors.