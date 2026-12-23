//! Carries bytes between the phone app and the window that is waiting for it.
//! The bytes are locked by the page (see src/model/link.ts); nothing here can
//! read them. Nothing listens until "Receive from phone" is open, and it stops
//! when that closes.

use base64::{engine::general_purpose::STANDARD, Engine};
use std::io::{self, Read, Write};
use std::net::{IpAddr, Ipv4Addr, SocketAddr, TcpListener, TcpStream};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc::{channel, Receiver, Sender};
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::Duration;
use tauri::Emitter;

pub const HELLO: usize = 16;
const MOST: usize = 256 * 1024 * 1024;

/// The page's reply to a message, and the greeting for the next conversation.
pub struct Answer {
    pub data: Vec<u8>,
    pub hello: Vec<u8>,
}

struct Open {
    stop: Arc<AtomicBool>,
    answers: Sender<Answer>,
}

#[derive(Default)]
pub struct Link(Mutex<Option<Open>>);

#[derive(serde::Serialize)]
pub struct Listening {
    port: u16,
    hosts: Vec<String>,
}

/// Only machines on the same network, never the internet.
fn nearby(address: IpAddr) -> bool {
    let near = |ip: Ipv4Addr| ip.is_private() || ip.is_link_local() || ip.is_loopback();
    match address {
        IpAddr::V4(ip) => near(ip),
        IpAddr::V6(ip) => ip.to_ipv4_mapped().is_some_and(near),
    }
}

pub fn write_frame(to: &mut impl Write, data: &[u8]) -> io::Result<()> {
    to.write_all(&(data.len() as u32).to_be_bytes())?;
    to.write_all(data)?;
    to.flush()
}

pub fn read_frame(from: &mut impl Read) -> io::Result<Vec<u8>> {
    let mut size = [0; 4];
    from.read_exact(&mut size)?;
    let size = u32::from_be_bytes(size) as usize;
    if size > MOST {
        return Err(io::Error::new(io::ErrorKind::InvalidData, "too large"));
    }
    // Grows as bytes arrive, so a false size takes no memory.
    let mut data = Vec::new();
    from.take(size as u64).read_to_end(&mut data)?;
    if data.len() < size {
        return Err(io::ErrorKind::UnexpectedEof.into());
    }
    Ok(data)
}

/// Greets a phone, passes on its message, and sends back the page's answer.
/// Returns the greeting for the next one.
fn converse(mut phone: TcpStream, hello: &[u8], pass_on: &impl Fn(Vec<u8>), answers: &Receiver<Answer>) -> io::Result<Vec<u8>> {
    phone.set_nonblocking(false)?;
    phone.set_read_timeout(Some(Duration::from_secs(15)))?;
    phone.set_write_timeout(Some(Duration::from_secs(15)))?;
    phone.write_all(hello)?;
    let message = read_frame(&mut phone)?;
    while answers.try_recv().is_ok() {}
    pass_on(message);
    let answer = answers
        .recv_timeout(Duration::from_secs(90))
        .map_err(|_| io::Error::from(io::ErrorKind::TimedOut))?;
    // A phone that has gone away still used its greeting up.
    let _ = write_frame(&mut phone, &answer.data);
    Ok(answer.hello)
}

/// One phone at a time, until told to stop.
pub fn serve(listener: TcpListener, mut hello: Vec<u8>, stop: Arc<AtomicBool>, pass_on: impl Fn(Vec<u8>), answers: Receiver<Answer>) {
    if listener.set_nonblocking(true).is_err() {
        return;
    }
    while !stop.load(Ordering::Relaxed) {
        match listener.accept() {
            Ok((phone, from)) if nearby(from.ip()) => {
                if let Ok(next) = converse(phone, &hello, &pass_on, &answers) {
                    hello = next;
                }
            }
            Ok(_) => {}
            Err(_) => thread::sleep(Duration::from_millis(100)),
        }
    }
}

fn hosts() -> Vec<String> {
    let mut found: Vec<Ipv4Addr> = if_addrs::get_if_addrs()
        .unwrap_or_default()
        .into_iter()
        .filter_map(|face| match face.ip() {
            IpAddr::V4(ip) if ip.is_private() => Some(ip),
            _ => None,
        })
        .collect();
    // Home networks are mostly 192.168; the others are often virtual machines.
    found.sort_by_key(|ip| (ip.octets()[0] != 192, *ip));
    found.dedup();
    found.truncate(6);
    found.iter().map(Ipv4Addr::to_string).collect()
}

fn bytes(text: &str) -> Result<Vec<u8>, String> {
    STANDARD.decode(text).map_err(|_| "That message was not valid.".to_string())
}

#[tauri::command]
pub fn phone_listen(app: tauri::AppHandle, state: tauri::State<Link>, port: u16, hello: String) -> Result<Listening, String> {
    let hello = bytes(&hello)?;
    if hello.len() != HELLO {
        return Err("That greeting was not valid.".into());
    }
    let hosts = hosts();
    if hosts.is_empty() {
        return Err("This computer isn't on a home network. Connect it to the same Wi-Fi as the phone.".into());
    }
    let mut open = state.0.lock().map_err(|_| "Could not start listening.")?;
    if let Some(old) = open.take() {
        old.stop.store(true, Ordering::Relaxed);
        drop(old);
        thread::sleep(Duration::from_millis(150));
    }
    let any = |port| TcpListener::bind(SocketAddr::from((Ipv4Addr::UNSPECIFIED, port)));
    let listener = any(port).or_else(|_| any(0)).map_err(|err| format!("Could not start listening: {err}"))?;
    let port = listener.local_addr().map_err(|err| err.to_string())?.port();
    let stop = Arc::new(AtomicBool::new(false));
    let (answers, wait) = channel();
    *open = Some(Open { stop: stop.clone(), answers });
    thread::spawn(move || {
        serve(listener, hello, stop, |message| drop(app.emit("phone-message", STANDARD.encode(message))), wait);
    });
    Ok(Listening { port, hosts })
}

#[tauri::command]
pub fn phone_answer(state: tauri::State<Link>, data: String, hello: String) -> Result<(), String> {
    let answer = Answer { data: bytes(&data)?, hello: bytes(&hello)? };
    if let Some(open) = state.0.lock().map_err(|_| "Could not answer.")?.as_ref() {
        let _ = open.answers.send(answer);
    }
    Ok(())
}

#[tauri::command]
pub fn phone_stop(state: tauri::State<Link>) {
    if let Ok(mut open) = state.0.lock() {
        if let Some(old) = open.take() {
            old.stop.store(true, Ordering::Relaxed);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn passes_messages_both_ways_and_stops() {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let at = listener.local_addr().unwrap();
        let stop = Arc::new(AtomicBool::new(false));
        let (answers, wait) = channel();
        let halt = stop.clone();
        let serving = thread::spawn(move || {
            let reply = |message: Vec<u8>| {
                let data = message.iter().rev().copied().collect();
                answers.send(Answer { data, hello: vec![2; HELLO] }).unwrap();
            };
            serve(listener, vec![1; HELLO], halt, reply, wait);
        });
        // Someone who connects and says nothing useful doesn't end it.
        drop(TcpStream::connect(at).unwrap());
        for greeting in [1, 2] {
            let mut phone = TcpStream::connect(at).unwrap();
            let mut hello = [0; HELLO];
            phone.read_exact(&mut hello).unwrap();
            assert_eq!(hello, [greeting; HELLO]);
            write_frame(&mut phone, b"abc").unwrap();
            assert_eq!(read_frame(&mut phone).unwrap(), b"cba");
        }
        stop.store(true, Ordering::Relaxed);
        serving.join().unwrap();
        assert!(TcpStream::connect(at).is_err());
    }

    #[test]
    fn refuses_false_sizes_and_strangers() {
        assert!(read_frame(&mut &[255u8, 255, 255, 255, 0][..]).is_err());
        assert!(read_frame(&mut &[0u8, 0, 0, 9, 1][..]).is_err());
        assert!(nearby("192.168.1.4".parse().unwrap()));
        assert!(!nearby("8.8.8.8".parse().unwrap()));
    }
}
