use std::sync::Mutex;

use serde::Serialize;
use sysinfo::{Pid, ProcessesToUpdate, System, Users};
use tauri::State;

pub struct SysmonState {
    sys: Mutex<System>,
    users: Mutex<Users>,
}

impl Default for SysmonState {
    fn default() -> Self {
        let mut sys = System::new();
        sys.refresh_cpu_usage();
        Self {
            sys: Mutex::new(sys),
            users: Mutex::new(Users::new_with_refreshed_list()),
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
    let mut sys = state.sys.lock().unwrap_or_else(|e| e.into_inner());
    let users = state.users.lock().unwrap_or_else(|e| e.into_inner());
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
        .map(|(pid, p)| {
            let user = p
                .user_id()
                .map(|uid| {
                    users
                        .get_user_by_id(uid)
                        .map(|u| u.name().to_string())
                        .unwrap_or_else(|| uid.to_string())
                })
                .unwrap_or_default();
            ProcInfo {
                pid: pid.as_u32(),
                name: p.name().to_string_lossy().into_owned(),
                cpu: p.cpu_usage(),
                mem: p.memory(),
                user,
            }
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
    if pid <= 1 {
        return Err("Refusing to signal init/kernel process".to_string());
    }
    let sys = state.sys.lock().unwrap_or_else(|e| e.into_inner());
    if let Some(proc) = sys.process(Pid::from_u32(pid)) {
        Ok(proc.kill())
    } else {
        Ok(false)
    }
}
