use std::sync::Mutex;

use serde::Serialize;
use sysinfo::{Pid, ProcessesToUpdate, System};
use tauri::State;

pub struct SysmonState {
    sys: Mutex<System>,
}

impl Default for SysmonState {
    fn default() -> Self {
        Self {
            sys: Mutex::new(System::new()),
        }
    }
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProcInfo {
    pub pid: u32,
    pub name: String,
    pub cpu: f32,
    pub mem: u64,
    pub user: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SysmonSnapshot {
    pub cpus: Vec<f32>,
    pub mem_used: u64,
    pub mem_total: u64,
    pub swap_used: u64,
    pub swap_total: u64,
    pub uptime: u64,
    pub processes: Vec<ProcInfo>,
}

#[tauri::command]
pub async fn sysmon_snapshot(state: State<'_, SysmonState>) -> Result<SysmonSnapshot, String> {
    let mut sys = state.sys.lock().map_err(|e| e.to_string())?;
    sys.refresh_cpu_usage();
    sys.refresh_memory();
    sys.refresh_processes(ProcessesToUpdate::All, true);

    let cpus = sys.cpus().iter().map(|c| c.cpu_usage()).collect();
    let mem_used = sys.used_memory();
    let mem_total = sys.total_memory();
    let swap_used = sys.used_swap();
    let swap_total = sys.total_swap();
    let uptime = System::uptime();

    let processes = sys
        .processes()
        .iter()
        .map(|(pid, p)| ProcInfo {
            pid: pid.as_u32(),
            name: p.name().to_string_lossy().into_owned(),
            cpu: p.cpu_usage(),
            mem: p.memory(),
            user: p.user_id().map(|u| u.to_string()).unwrap_or_default(),
        })
        .collect();

    Ok(SysmonSnapshot {
        cpus,
        mem_used,
        mem_total,
        swap_used,
        swap_total,
        uptime,
        processes,
    })
}

#[tauri::command]
pub async fn sysmon_kill(state: State<'_, SysmonState>, pid: u32) -> Result<bool, String> {
    let sys = state.sys.lock().map_err(|e| e.to_string())?;
    if let Some(proc) = sys.process(Pid::from_u32(pid)) {
        Ok(proc.kill())
    } else {
        Ok(false)
    }
}
