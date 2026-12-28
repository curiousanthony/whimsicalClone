cask "whimsy" do
  version "0.1.4"
  sha256 "075d8569dc400b1a4d22c0ae258bedc45cf0da91c589cc456456fadeb500fa90"

  url "https://github.com/curiousanthony/whimsy/releases/download/v#{version}/Whimsy-#{version}.dmg"
  name "Whimsy"
  desc "Offline-first native macOS canvas for mind maps, diagrams, and wireframes"
  homepage "https://github.com/curiousanthony/whimsy"

  livecheck do
    url :url
    strategy :github_latest
  end

  auto_updates true
  depends_on macos: ">= :ventura"

  app "Whimsy.app"

  zap trash: [
    "~/Library/Application Support/com.curiousanthony.whimsicalclone",
    "~/Library/Caches/com.curiousanthony.whimsicalclone",
    "~/Library/Preferences/com.curiousanthony.whimsicalclone.plist",
    "~/Library/Saved Application State/com.curiousanthony.whimsicalclone.savedState",
  ]
end
