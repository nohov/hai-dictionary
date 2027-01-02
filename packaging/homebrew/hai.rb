cask "hai" do
  arch arm: "", intel: "-intel"

  version "0.3.1"
  sha256 arm:   "REPLACE_WITH_ARM64_DMG_SHA256",
         intel: "REPLACE_WITH_INTEL_DMG_SHA256"

  url "https://github.com/nohov/hai-dictionary/releases/download/v#{version}/Hai-#{version}-mac#{arch}.dmg"
  name "Hai"
  desc "Free, offline Chinese dictionary, reader, handwriting lookup and flashcards"
  homepage "https://nohov.github.io/hai-dictionary/"

  livecheck do
    url :url
    strategy :github_latest
  end

  app "Hai.app"

  zap trash: [
    "~/Library/Application Support/Hai",
    "~/Library/Preferences/local.hai.dictionary.plist",
    "~/Library/Saved Application State/local.hai.dictionary.savedState",
  ]
end
