pub type Check<T> = Result<T, &'static str>;
pub const DENIED: &str = "Invalid session";
pub const FULL: &str = "Room full";
